/**
 * DJI Cloud API Integration with Live Telemetry Dashboard
 * 
 * This application connects to DJI Cloud API, subscribes to drone telemetry via MQTT,
 * and streams real-time data to a web dashboard using WebSocket.
 */

const mqtt = require('mqtt');
const WebSocket = require('ws');
const express = require('express');
const http = require('http');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// ========================================
// CONFIGURATION - Load credentials
// ========================================
const credentials = JSON.parse(fs.readFileSync('./credentials.json', 'utf8'));

const DJI_CONFIG = {
  // DJI Cloud API credentials - stored in credentials.json
  APP_KEY: credentials.apiKey,
  APP_LICENSE: credentials.appLicense,
  
  // DJI Cloud MQTT Broker endpoints (official DJI Cloud API endpoints)
  MQTT_BROKER: 'mqtt://mqtt.dji.com', // or mqtts://mqtt.dji.com for SSL
  MQTT_PORT: 1883,
  
  // WebSocket server configuration
  WS_PORT: 8080,
  HTTP_PORT: 3000
};

// ========================================
// EXTENDED SIMULATION CONFIGURATION
// ========================================
const SIMULATION_CONFIG = {
  // Enable/disable extended simulation mode
  EXTENDED_MODE: true,
  
  // Network simulation
  NETWORK_LATENCY_MIN: 50,
  NETWORK_LATENCY_MAX: 1000,
  PACKET_LOSS_RATE: 0.05,  // 5%
  DISCONNECT_PROBABILITY: 0.001,
  DISCONNECT_DURATION_MIN: 5000,
  DISCONNECT_DURATION_MAX: 10000,
  
  // GPS simulation
  GPS_JUMP_PROBABILITY: 0.02,
  GPS_JUMP_DISTANCE_MIN: 5,
  GPS_JUMP_DISTANCE_MAX: 30,
  
  // Battery simulation
  BATTERY_DROP_PROBABILITY: 0.01,
  BATTERY_DROP_AMOUNT_MIN: 5,
  BATTERY_DROP_AMOUNT_MAX: 15,
  
  // Battery Zero Scenario
  BATTERY_ZERO_SCENARIO_ENABLED: false,  // Toggle to trigger battery zero event
  
  // Sensor errors
  INVALID_SENSOR_PROBABILITY: 0.03,
  
  // Flight mode changes
  MODE_TRANSITION_PROBABILITY: 0.005,
  
  // Timestamp irregularities
  TIMESTAMP_DELAY_PROBABILITY: 0.02,
  TIMESTAMP_DELAY_MAX: 5000,
  
  // RC Input Spikes (Radio interference)
  RC_SPIKE_PROBABILITY: 0.03,          // 3% chance per update
  RC_SPIKE_MAGNITUDE_MIN: 300,         // Minimum spike from center (PWM units)
  RC_SPIKE_MAGNITUDE_MAX: 500,         // Maximum spike from center (PWM units)
  
  // Battery Drain Simulation (Realistic physics-based model)
  BATTERY_BASE_DRAIN_RATE: 0.012,      // % per second at hover
  BATTERY_SPEED_FACTOR: 0.18,          // Drain multiplier per m/s speed
  BATTERY_ALTITUDE_FACTOR: 0.003,      // Drain multiplier per meter altitude
  BATTERY_MANEUVER_FACTOR: 0.30,       // Drain multiplier during aggressive maneuvers
  BATTERY_TEMP_RISE_RATE: 0.015,       // °C per second under load
  BATTERY_TEMP_COOLING_RATE: 0.008,    // °C per second when idle
  BATTERY_CAPACITY_MAH: 5880,          // DJI TB65 Intelligent Flight Battery (6S)
  BATTERY_NOMINAL_VOLTAGE: 22.2        // 6S LiPo nominal voltage (3.7V x 6)
};

// ========================================
// GLOBAL STATE
// ========================================
let mqttClient = null;
let connectedWebSockets = new Set();
let latestTelemetry = null;
let simulatorState = {
  isDisconnected: false,
  lastPosition: { latitude: 37.7749, longitude: -122.4194 },
  batteryLevel: 85,
  altitude: 0,
  direction: 1,
  flightMode: 'P-GPS',
  alerts: [],
  
  // Enhanced Battery State
  battery: {
    percentage: 100,
    voltage: 25.2,                       // 4.2V per cell * 6 cells (fully charged)
    current: 0,                          // Amperes drawn
    temperature: 25,                     // Ambient temperature in °C
    remainingCapacityMah: 5880,
    totalDischarged: 0,
    lastUpdateTime: Date.now(),
    health_status: 'GOOD',
    cycleCount: 45,                      // Battery age (for realism)
    lastAlertPercentage: 100             // For alert deduplication
  }
};

// ========================================
// DJI CLOUD API AUTHENTICATION
// ========================================
/**
 * Authenticate with DJI Cloud API to get access token
 * This is required before connecting to MQTT broker
 */
async function authenticateWithDJI() {
  console.log('🔐 Authenticating with DJI Cloud API...');
  
  try {
    // DJI Cloud API authentication endpoint
    const authUrl = 'https://api.dji.com/v1/auth/token';
    
    const response = await axios.post(authUrl, {
      app_key: DJI_CONFIG.APP_KEY,
      app_license: DJI_CONFIG.APP_LICENSE
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    if (response.data && response.data.data && response.data.data.access_token) {
      console.log('✅ Authentication successful!');
      return response.data.data.access_token;
    } else {
      throw new Error('Invalid authentication response');
    }
  } catch (error) {
    console.error('❌ Authentication failed:', error.message);
    // For development/testing, we'll continue without token
    // In production, you must handle this error properly
    console.log('⚠️  Continuing without token for testing purposes...');
    return null;
  }
}

// ========================================
// MQTT CONNECTION AND TELEMETRY SUBSCRIPTION
// ========================================
/**
 * Connect to DJI Cloud MQTT Broker and subscribe to telemetry topics
 * @param {string} accessToken - DJI Cloud API access token
 */
function connectToMQTTBroker(accessToken) {
  console.log('🔌 Connecting to DJI Cloud MQTT Broker...');
  
  // MQTT connection options
  const mqttOptions = {
    clientId: `dji_dashboard_${Date.now()}`,
    clean: true,
    reconnectPeriod: 5000,
    connectTimeout: 30000,
    // If you have authentication token, add it here
    username: DJI_CONFIG.APP_KEY,
    password: accessToken || DJI_CONFIG.APP_LICENSE,
  };
  
  // Connect to MQTT broker
  mqttClient = mqtt.connect(DJI_CONFIG.MQTT_BROKER, mqttOptions);
  
  // Connection successful
  mqttClient.on('connect', () => {
    console.log('✅ Connected to DJI Cloud MQTT Broker!');
    
    // Subscribe to telemetry topics for Matrice 4E
    // DJI Cloud API uses these topic patterns:
    // - thing/product/{sn}/osd - Onboard telemetry data
    // - thing/product/{sn}/state - Device state
    // - sys/product/{sn}/status - System status
    
    const topics = [
      'thing/product/+/osd',      // Telemetry data (+ is wildcard for any drone SN)
      'thing/product/+/state',    // Device state
      'sys/product/+/status',     // System status
      'thing/product/+/requests', // Requests/commands
    ];
    
    topics.forEach(topic => {
      mqttClient.subscribe(topic, (err) => {
        if (!err) {
          console.log(`📡 Subscribed to topic: ${topic}`);
        } else {
          console.error(`❌ Failed to subscribe to ${topic}:`, err);
        }
      });
    });
  });
  
  // Handle incoming MQTT messages (telemetry data)
  mqttClient.on('message', (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());
      
      // Parse and format telemetry data
      const telemetryData = parseTelemetryData(topic, payload);
      
      // Store latest telemetry
      latestTelemetry = telemetryData;
      
      // Broadcast to all connected WebSocket clients
      broadcastToWebSockets(telemetryData);
      
      // Log telemetry (every 5 seconds to avoid spam)
      if (!global.lastLogTime || Date.now() - global.lastLogTime > 5000) {
        console.log('📊 Telemetry Update:', JSON.stringify(telemetryData, null, 2));
        global.lastLogTime = Date.now();
      }
    } catch (error) {
      console.error('Error parsing MQTT message:', error);
    }
  });
  
  // Handle MQTT errors
  mqttClient.on('error', (error) => {
    console.error('❌ MQTT Error:', error.message);
  });
  
  // Handle MQTT disconnection
  mqttClient.on('close', () => {
    console.log('⚠️  MQTT Connection closed. Attempting to reconnect...');
  });
}

/**
 * Parse telemetry data from MQTT message
 * Extracts the fields requested: battery, position, altitude, speed, heading, flight status
 */
function parseTelemetryData(topic, payload) {
  const timestamp = new Date().toISOString();
  
  // Initialize telemetry object
  const telemetry = {
    timestamp: timestamp,
    topic: topic,
    rawData: payload
  };
  
  // Extract telemetry based on DJI Cloud API data structure
  // The actual structure depends on the specific DJI product and firmware
  // This is a generic parser that adapts to common DJI telemetry formats
  
  if (payload.data) {
    const data = payload.data;
    
    // Battery information
    telemetry.battery = {
      percentage: data.capacity_percent || data.battery_percent || 0,
      voltage: data.voltage || null,
      temperature: data.temperature || null,
      state: getBatteryState(data.capacity_percent || data.battery_percent || 0)
    };
    
    // Position (GPS coordinates)
    telemetry.position = {
      latitude: data.latitude || data.lat || 0,
      longitude: data.longitude || data.lng || 0,
      accuracy: data.gps_accuracy || null
    };
    
    // Altitude (in meters)
    telemetry.altitude = {
      absolute: data.elevation || data.altitude || 0,
      relative: data.height || data.relative_height || 0
    };
    
    // Speed (in m/s)
    telemetry.speed = {
      horizontal: data.horizontal_speed || data.speed || 0,
      vertical: data.vertical_speed || 0,
      total: Math.sqrt(
        Math.pow(data.horizontal_speed || 0, 2) + 
        Math.pow(data.vertical_speed || 0, 2)
      )
    };
    
    // Heading (in degrees, 0-360)
    telemetry.heading = data.attitude_head || data.yaw || data.heading || 0;
    
    // Flight status
    telemetry.flightStatus = {
      mode: data.mode_code || data.flight_mode || 'UNKNOWN',
      isFlying: data.is_flying || false,
      armed: data.motor_status || false,
      gpsSignal: data.gps_level || 0
    };
  } else {
    // If data structure is different, populate with sample/default values
    telemetry.battery = { percentage: 0, state: 'UNKNOWN' };
    telemetry.position = { latitude: 0, longitude: 0 };
    telemetry.altitude = { absolute: 0, relative: 0 };
    telemetry.speed = { horizontal: 0, vertical: 0, total: 0 };
    telemetry.heading = 0;
    telemetry.flightStatus = { mode: 'UNKNOWN', isFlying: false };
  }
  
  return telemetry;
}

/**
 * Determine battery state based on percentage
 */
function getBatteryState(percentage) {
  if (percentage > 80) return 'EXCELLENT';
  if (percentage > 50) return 'GOOD';
  if (percentage > 30) return 'FAIR';
  if (percentage > 15) return 'LOW';
  return 'CRITICAL';
}

/**
 * Calculate battery drain based on flight dynamics
 * Returns percentage drain per update
 */
function calculateBatteryDrain(speed, altitude, pitch, roll, deltaTimeMs) {
  const config = SIMULATION_CONFIG;
  
  // Base drain rate (hovering)
  let drainRate = config.BATTERY_BASE_DRAIN_RATE;
  
  // Speed factor - more speed requires more power
  const speedFactor = speed * config.BATTERY_SPEED_FACTOR;
  drainRate += speedFactor;
  
  // Altitude factor - higher altitude requires more power to maintain lift
  const altitudeFactor = (altitude / 100) * config.BATTERY_ALTITUDE_FACTOR;
  drainRate += altitudeFactor;
  
  // Maneuver factor - aggressive attitude changes require high power
  const maneuverLoad = (Math.abs(pitch) + Math.abs(roll)) / 90; // Normalized 0-1
  drainRate += maneuverLoad * config.BATTERY_MANEUVER_FACTOR;
  
  // Convert to percentage drain for this update (deltaTime in ms)
  const percentageDrain = drainRate * (deltaTimeMs / 1000);
  
  return percentageDrain;
}

/**
 * Calculate current draw based on flight dynamics
 * Returns current in Amperes
 */
function calculateBatteryCurrent(speed, altitude, pitch, roll) {
  // DJI Matrice 4E typical current draw:
  // Hovering: 8-12A
  // Cruising: 15-25A
  // Full speed: 30-45A
  // Aggressive maneuvers: 45-60A
  
  const baseCurrentHover = 10; // Amperes at hover
  const speedCurrent = speed * 1.8; // Additional current per m/s
  const altitudeCurrent = (altitude / 100) * 0.8; // Slight altitude effect
  
  // Maneuver load calculation
  const maneuverLoad = (Math.abs(pitch) + Math.abs(roll)) / 90;
  const maneuverCurrent = maneuverLoad * 20; // Up to 20A additional during aggressive maneuvers
  
  const totalCurrent = baseCurrentHover + speedCurrent + altitudeCurrent + maneuverCurrent;
  
  // Add realistic noise ±1A
  return Math.max(0, totalCurrent + (Math.random() - 0.5) * 2);
}

/**
 * Calculate battery temperature based on load
 * Returns temperature in Celsius
 */
function calculateBatteryTemperature(current, currentTemp, ambient, deltaTimeMs) {
  const config = SIMULATION_CONFIG;
  
  let tempChange = 0;
  
  // Temperature rises with high current draw
  if (current > 15) {
    // Under load - temperature rises
    const loadFactor = Math.min(1, (current - 15) / 35); // Normalized 0-1
    tempChange = config.BATTERY_TEMP_RISE_RATE * loadFactor * (deltaTimeMs / 1000);
  } else {
    // Low load or idle - temperature cools toward ambient
    if (currentTemp > ambient) {
      tempChange = -config.BATTERY_TEMP_COOLING_RATE * (deltaTimeMs / 1000);
    }
  }
  
  // Apply change and clamp to realistic limits
  const newTemp = currentTemp + tempChange;
  return Math.max(ambient, Math.min(65, newTemp)); // Max 65°C for safety
}

/**
 * Calculate remaining flight time based on current conditions
 * Returns remaining time in minutes
 */
function calculateRemainingFlightTime(percentage, current) {
  const config = SIMULATION_CONFIG;
  
  // Remaining capacity in mAh
  const remainingMah = (percentage / 100) * config.BATTERY_CAPACITY_MAH;
  
  // Average current draw (use minimum of 8A to avoid division issues)
  const avgCurrent = Math.max(current, 8);
  
  // Time = Capacity / Current (in hours), convert to minutes
  const remainingTimeHours = remainingMah / (avgCurrent * 1000);
  const remainingTimeMinutes = remainingTimeHours * 60;
  
  // Apply safety margin - never use last 10% (reserve for emergency landing)
  const safetyMargin = 0.90;
  const adjustedTime = remainingTimeMinutes * safetyMargin;
  
  return Math.max(0, adjustedTime);
}

/**
 * Calculate individual cell voltages for realism
 * Returns array of 6 cell voltages
 */
function calculateCellVoltages(percentage) {
  // LiPo voltage curve per cell:
  // 100%: 4.2V, 75%: 3.9V, 50%: 3.7V, 25%: 3.5V, 0%: 3.3V (cutoff)
  
  const maxVoltage = 4.2;
  const nominalVoltage = 3.7;
  const minVoltage = 3.3;
  
  let baseVoltage;
  if (percentage > 50) {
    // Upper curve (50-100%): 3.7V to 4.2V
    const range = maxVoltage - nominalVoltage;
    baseVoltage = nominalVoltage + (range * ((percentage - 50) / 50));
  } else {
    // Lower curve (0-50%): 3.3V to 3.7V
    const range = nominalVoltage - minVoltage;
    baseVoltage = minVoltage + (range * (percentage / 50));
  }
  
  // Create 6 cells with slight variance (realistic cell imbalance)
  const cellVoltages = [];
  for (let i = 0; i < 6; i++) {
    const variance = (Math.random() - 0.5) * 0.06; // ±0.03V variance
    const cellVoltage = Math.max(3.0, Math.min(4.25, baseVoltage + variance));
    cellVoltages.push(cellVoltage);
  }
  
  return cellVoltages;
}

/**
 * Update battery state based on current flight dynamics
 * Returns updated battery object
 */
function updateBatteryState(speed, altitude, pitch, roll) {
  const battery = simulatorState.battery;
  const now = Date.now();
  const deltaTime = now - battery.lastUpdateTime;
  
  // Skip if update too soon (prevent runaway drain)
  if (deltaTime < 100) return battery;
  
  // Calculate battery drain
  const drainPercentage = calculateBatteryDrain(speed, altitude, pitch, roll, deltaTime);
  battery.percentage = Math.max(0, battery.percentage - drainPercentage);
  
  // Calculate current draw
  battery.current = calculateBatteryCurrent(speed, altitude, pitch, roll);
  
  // Update capacity tracking
  const capacityDrained = (battery.current * (deltaTime / 1000)) / 3600 * 1000; // mAh
  battery.remainingCapacityMah = Math.max(0, battery.remainingCapacityMah - capacityDrained);
  battery.totalDischarged += capacityDrained;
  
  // Calculate temperature
  battery.temperature = calculateBatteryTemperature(
    battery.current, 
    battery.temperature, 
    25, // Ambient temp
    deltaTime
  );
  
  // Calculate cell voltages
  const cellVoltages = calculateCellVoltages(battery.percentage);
  battery.voltage = cellVoltages.reduce((sum, v) => sum + v, 0);
  
  // Determine health status
  if (battery.percentage < 10 || battery.temperature > 55) {
    battery.health_status = 'CRITICAL';
  } else if (battery.percentage < 20 || battery.temperature > 50) {
    battery.health_status = 'WARNING';
  } else {
    battery.health_status = 'GOOD';
  }
  
  battery.lastUpdateTime = now;
  
  return battery;
}

/**
 * Calculate distance between two GPS coordinates (Haversine formula)
 * Returns distance in meters
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;
  
  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  
  return R * c;
}

/**
 * Validate telemetry data and generate alerts
 */
function validateTelemetry(telemetry, previousTelemetry) {
  const alerts = [];
  
  // Enhanced Battery validation
  if (telemetry.battery) {
    const battery = telemetry.battery;
    const state = simulatorState.battery;
    
    // Critical battery level
    if (battery.percentage < 10) {
      // Only alert once per threshold to avoid spam
      if (state.lastAlertPercentage >= 10) {
        alerts.push({
          level: 'critical',
          type: 'battery',
          message: `\ud83d\udd0b CRITICAL BATTERY: ${battery.percentage.toFixed(1)}% - Land immediately! (${battery.remaining_time.toFixed(1)} min remaining)`
        });
        state.lastAlertPercentage = battery.percentage;
      }
    }
    // Low battery warning
    else if (battery.percentage < 20) {
      if (state.lastAlertPercentage >= 20) {
        alerts.push({
          level: 'warning',
          type: 'battery',
          message: `\ud83d\udd0b Low battery: ${battery.percentage.toFixed(1)}% - Return to home recommended (${battery.remaining_time.toFixed(1)} min remaining)`
        });
        state.lastAlertPercentage = battery.percentage;
      }
    } else {
      // Reset alert tracking when battery is healthy
      if (state.lastAlertPercentage < 20) {
        state.lastAlertPercentage = 100;
      }
    }
    
    // Critical temperature warning
    if (battery.temperature > 55) {
      alerts.push({
        level: 'critical',
        type: 'battery',
        message: `\ud83d\udd0b CRITICAL TEMPERATURE: ${battery.temperature.toFixed(1)}\u00b0C - Land immediately!`
      });
    }
    // High temperature warning
    else if (battery.temperature > 50) {
      alerts.push({
        level: 'warning',
        type: 'battery',
        message: `\ud83d\udd0b Battery overheating: ${battery.temperature.toFixed(1)}\u00b0C - Reduce load`
      });
    }
    
    // High current draw warning
    if (battery.current > 50) {
      alerts.push({
        level: 'warning',
        type: 'battery',
        message: `\ud83d\udd0b High current draw: ${battery.current.toFixed(1)}A - Battery draining rapidly`
      });
    }
    
    // Low voltage warning (cell voltage too low for percentage)
    if (battery.voltage < 19.8 && battery.percentage > 5) {
      alerts.push({
        level: 'warning',
        type: 'battery',
        message: `\ud83d\udd0b Low voltage: ${battery.voltage.toFixed(2)}V - Battery may be damaged`
      });
    }
  }
  
  // GPS jump validation
  if (previousTelemetry && previousTelemetry.position && telemetry.position) {
    const distance = calculateDistance(
      previousTelemetry.position.latitude,
      previousTelemetry.position.longitude,
      telemetry.position.latitude,
      telemetry.position.longitude
    );
    
    if (distance > 15) {
      alerts.push({
        level: 'warning',
        type: 'gps',
        message: `GPS jump detected: ${distance.toFixed(1)}m`
      });
    }
  }
  
  // Altitude validation
  if (telemetry.altitude && (telemetry.altitude.relative < -5 || telemetry.altitude.relative > 500)) {
    alerts.push({
      level: 'error',
      type: 'altitude',
      message: `Invalid altitude: ${telemetry.altitude.relative.toFixed(1)}m`
    });
  }
  
  // Speed validation
  if (telemetry.speed && (telemetry.speed.total > 25 || telemetry.speed.total < 0)) {
    alerts.push({
      level: 'error',
      type: 'speed',
      message: `Invalid speed: ${telemetry.speed.total.toFixed(1)} m/s`
    });
  }
  
  // Attitude validation
  if (telemetry.attitude) {
    if (Math.abs(telemetry.attitude.pitch) > 45 || Math.abs(telemetry.attitude.roll) > 45) {
      alerts.push({
        level: 'warning',
        type: 'attitude',
        message: `Extreme attitude: Pitch=${telemetry.attitude.pitch.toFixed(1)}° Roll=${telemetry.attitude.roll.toFixed(1)}°`
      });
    }
  }
  
  // GPS signal validation
  if (telemetry.flightStatus && telemetry.flightStatus.gpsSignal < 4) {
    alerts.push({
      level: 'warning',
      type: 'gps',
      message: `Weak GPS signal: ${telemetry.flightStatus.gpsSignal} satellites`
    });
  }
  
  // RC input spike detection (PWM should be 1000-2000)
  if (telemetry.rcInputs) {
    const channels = ['throttle', 'roll', 'pitch', 'yaw'];
    channels.forEach(channel => {
      const value = telemetry.rcInputs[channel];
      if (value < 1000 || value > 2000) {
        alerts.push({
          level: 'warning',
          type: 'rc_spike',
          message: `RC ${channel.toUpperCase()} spike: ${Math.round(value)} PWM (normal: 1000-2000)`
        });
      }
    });
  }
  
  return alerts;
}

// ========================================
// WEBSOCKET SERVER FOR DASHBOARD
// ========================================
/**
 * Create WebSocket server to stream telemetry to web dashboard
 */
function createWebSocketServer() {
  const wss = new WebSocket.Server({ port: DJI_CONFIG.WS_PORT });
  
  console.log(`🌐 WebSocket server: ws://localhost:${DJI_CONFIG.WS_PORT}`);
  
  wss.on('connection', (ws) => {
    console.log('📱 New dashboard client connected');
    connectedWebSockets.add(ws);
    
    // Send latest telemetry immediately upon connection
    if (latestTelemetry) {
      ws.send(JSON.stringify(latestTelemetry));
    }
    
    ws.on('close', () => {
      console.log('📱 Dashboard client disconnected');
      connectedWebSockets.delete(ws);
    });
    
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      connectedWebSockets.delete(ws);
    });
  });
}

/**
 * Broadcast telemetry data to all connected WebSocket clients
 */
function broadcastToWebSockets(data) {
  const message = JSON.stringify(data);
  
  connectedWebSockets.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  });
}

// ========================================
// HTTP SERVER FOR DASHBOARD UI
// ========================================
/**
 * Create Express HTTP server to serve the dashboard HTML
 */
function createHTTPServer() {
  const app = express();
  
  // Parse JSON bodies
  app.use(express.json());
  
  // Serve static files from public directory
  app.use(express.static('public'));
  
  // API endpoint to get latest telemetry
  app.get('/api/telemetry', (req, res) => {
    res.json(latestTelemetry || { message: 'No telemetry data available yet' });
  });
  
  // API endpoint to get simulation config
  app.get('/api/simulation/config', (req, res) => {
    res.json({
      extendedMode: SIMULATION_CONFIG.EXTENDED_MODE,
      config: SIMULATION_CONFIG
    });
  });
  
  // API endpoint to toggle extended mode
  app.post('/api/simulation/toggle', (req, res) => {
    SIMULATION_CONFIG.EXTENDED_MODE = !SIMULATION_CONFIG.EXTENDED_MODE;
    console.log(`🔧 Extended simulation mode: ${SIMULATION_CONFIG.EXTENDED_MODE ? 'ENABLED' : 'DISABLED'}`);
    res.json({
      extendedMode: SIMULATION_CONFIG.EXTENDED_MODE,
      message: `Extended mode ${SIMULATION_CONFIG.EXTENDED_MODE ? 'enabled' : 'disabled'}`
    });
  });
  
  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({ 
      status: 'ok', 
      mqtt: mqttClient ? mqttClient.connected : false,
      clients: connectedWebSockets.size,
      simulationMode: SIMULATION_CONFIG.EXTENDED_MODE ? 'Extended' : 'Basic'
    });
  });
  
  const server = http.createServer(app);
  
  server.listen(DJI_CONFIG.HTTP_PORT, () => {
    console.log(`🌐 HTTP server: http://localhost:${DJI_CONFIG.HTTP_PORT}`);
  });
}

// ========================================
// TELEMETRY SIMULATOR (FOR TESTING)
// ========================================
/**
 * Advanced telemetry simulator with Extended Mode support
 * Simulates realistic failure scenarios and edge cases
 */
function startTelemetrySimulator() {
  const mode = SIMULATION_CONFIG.EXTENDED_MODE ? 'Extended' : 'Basic';
  console.log(`🧪 Starting telemetry simulator (${mode} Mode)...`);
  
  if (SIMULATION_CONFIG.EXTENDED_MODE) {
    console.log('   ⚠️  Extended mode includes: Network latency, packet loss, GPS jumps, battery drops, sensor errors, RC spikes');
  }
  
  let previousTelemetry = null;
  
  setInterval(() => {
    // Skip if disconnected
    if (simulatorState.isDisconnected) {
      return;
    }
    
    // ==== PACKET LOSS ====
    if (SIMULATION_CONFIG.EXTENDED_MODE && Math.random() < SIMULATION_CONFIG.PACKET_LOSS_RATE) {
      console.log('📉 [SIM] Packet lost');
      return;
    }
    
    // ==== TEMPORARY DISCONNECTION ====
    if (SIMULATION_CONFIG.EXTENDED_MODE && !simulatorState.isDisconnected && 
        Math.random() < SIMULATION_CONFIG.DISCONNECT_PROBABILITY) {
      const duration = SIMULATION_CONFIG.DISCONNECT_DURATION_MIN + 
                      Math.random() * (SIMULATION_CONFIG.DISCONNECT_DURATION_MAX - SIMULATION_CONFIG.DISCONNECT_DURATION_MIN);
      
      console.log(`⚠️  [SIM] Connection lost for ${(duration/1000).toFixed(1)}s`);
      simulatorState.isDisconnected = true;
      
      broadcastToWebSockets({
        type: 'alert',
        level: 'critical',
        message: 'Drone connection lost',
        timestamp: new Date().toISOString()
      });
      
      setTimeout(() => {
        simulatorState.isDisconnected = false;
        console.log('✅ [SIM] Connection restored');
        broadcastToWebSockets({
          type: 'alert',
          level: 'info',
          message: 'Connection restored',
          timestamp: new Date().toISOString()
        });
      }, duration);
      
      return;
    }
    
    // ==== UPDATE STATE ====
    simulatorState.altitude += simulatorState.direction * 0.5;
    if (simulatorState.altitude > 100) simulatorState.direction = -1;
    if (simulatorState.altitude < 0) simulatorState.direction = 1;
    
    // ==== BATTERY ZERO SCENARIO ====
    if (SIMULATION_CONFIG.BATTERY_ZERO_SCENARIO_ENABLED && simulatorState.battery.percentage > 0) {
      // Instant battery depletion to 0%
      simulatorState.battery.percentage = 0;
      simulatorState.battery.voltage = 19.8;  // 3.3V per cell (cutoff voltage)
      simulatorState.battery.remainingCapacityMah = 0;
      simulatorState.battery.health_status = 'CRITICAL';
      
      console.log('🔋 [SIM] Battery sudden drop: -100%');
      
      // Generate critical alert
      broadcastToWebSockets({
        type: 'alert',
        level: 'critical',
        message: 'Critical: Battery depleted',
        timestamp: new Date().toISOString()
      });
      
      // Disable scenario after triggering once
      SIMULATION_CONFIG.BATTERY_ZERO_SCENARIO_ENABLED = false;
    }
    
    // ==== BATTERY DROP ====
    if (SIMULATION_CONFIG.EXTENDED_MODE && !SIMULATION_CONFIG.BATTERY_ZERO_SCENARIO_ENABLED && 
        Math.random() < SIMULATION_CONFIG.BATTERY_DROP_PROBABILITY) {
      const drop = SIMULATION_CONFIG.BATTERY_DROP_AMOUNT_MIN + 
                  Math.random() * (SIMULATION_CONFIG.BATTERY_DROP_AMOUNT_MAX - SIMULATION_CONFIG.BATTERY_DROP_AMOUNT_MIN);
      simulatorState.battery.percentage -= drop;
      simulatorState.battery.percentage = Math.max(5, simulatorState.battery.percentage);
      console.log(`🔋 [SIM] Battery sudden drop: -${drop.toFixed(1)}%`);
    }
    
    // Legacy battery level (keep for backwards compatibility)
    simulatorState.batteryLevel = simulatorState.battery.percentage;
    
    // ==== POSITION (GPS) ====
    let latitude = simulatorState.lastPosition.latitude + (Math.random() - 0.5) * 0.0001;
    let longitude = simulatorState.lastPosition.longitude + (Math.random() - 0.5) * 0.0001;
    
    // ==== GPS JUMP ====
    if (SIMULATION_CONFIG.EXTENDED_MODE && Math.random() < SIMULATION_CONFIG.GPS_JUMP_PROBABILITY) {
      const jumpDistance = SIMULATION_CONFIG.GPS_JUMP_DISTANCE_MIN + 
                          Math.random() * (SIMULATION_CONFIG.GPS_JUMP_DISTANCE_MAX - SIMULATION_CONFIG.GPS_JUMP_DISTANCE_MIN);
      const jumpAngle = Math.random() * 2 * Math.PI;
      
      const latOffset = (jumpDistance / 111000) * Math.cos(jumpAngle);
      const lonOffset = (jumpDistance / (111000 * Math.cos(latitude * Math.PI / 180))) * Math.sin(jumpAngle);
      
      latitude += latOffset;
      longitude += lonOffset;
      
      console.log(`📍 [SIM] GPS jump: ${jumpDistance.toFixed(1)}m`);
    }
    
    simulatorState.lastPosition = { latitude, longitude };
    
    // ==== FLIGHT MODE TRANSITION ====
    if (SIMULATION_CONFIG.EXTENDED_MODE && Math.random() < SIMULATION_CONFIG.MODE_TRANSITION_PROBABILITY) {
      const modes = ['P-GPS', 'ATTI', 'MANUAL', 'SPORT'];
      const currentIndex = modes.indexOf(simulatorState.flightMode);
      const newIndex = (currentIndex + 1) % modes.length;
      simulatorState.flightMode = modes[newIndex];
      console.log(`✈️  [SIM] Flight mode change: ${simulatorState.flightMode}`);
    }
    
    // ==== ATTITUDE (IMU) ====
    let pitch = -5 + Math.random() * 10;
    let roll = -5 + Math.random() * 10;
    let yaw = (Date.now() / 100) % 360;
    
    // ==== INVALID SENSOR READINGS ====
    if (SIMULATION_CONFIG.EXTENDED_MODE && Math.random() < SIMULATION_CONFIG.INVALID_SENSOR_PROBABILITY) {
      const errorType = Math.floor(Math.random() * 3);
      if (errorType === 0) {
        pitch = -60 + Math.random() * 120;
        console.log('⚠️  [SIM] Invalid pitch reading');
      } else if (errorType === 1) {
        roll = -60 + Math.random() * 120;
        console.log('⚠️  [SIM] Invalid roll reading');
      } else {
        yaw = 400 + Math.random() * 50;
        console.log('⚠️  [SIM] Invalid yaw reading');
      }
    }
    
    // ==== SPEED ====
    const horizontalSpeed = 5 + Math.random() * 3;
    const verticalSpeed = simulatorState.direction * 0.5;
    const totalSpeed = Math.sqrt(horizontalSpeed * horizontalSpeed + verticalSpeed * verticalSpeed);
    
    // ==== UPDATE BATTERY STATE ====
    updateBatteryState(totalSpeed, simulatorState.altitude, pitch, roll);
    
    // ==== RC INPUTS ====
    let rcInputs = {
      throttle: 1500 + Math.random() * 200,
      roll: 1500 + (Math.random() - 0.5) * 200,
      pitch: 1500 + (Math.random() - 0.5) * 200,
      yaw: 1500 + (Math.random() - 0.5) * 200,
      rssi: 85 + Math.random() * 10
    };
    
    // ==== RC INPUT SPIKE ====
    if (SIMULATION_CONFIG.EXTENDED_MODE && Math.random() < SIMULATION_CONFIG.RC_SPIKE_PROBABILITY) {
      const channels = ['throttle', 'roll', 'pitch', 'yaw'];
      const spikeChannel = channels[Math.floor(Math.random() * channels.length)];
      const spikeMagnitude = SIMULATION_CONFIG.RC_SPIKE_MAGNITUDE_MIN + 
                            Math.random() * (SIMULATION_CONFIG.RC_SPIKE_MAGNITUDE_MAX - SIMULATION_CONFIG.RC_SPIKE_MAGNITUDE_MIN);
      const spikeDirection = Math.random() > 0.5 ? 1 : -1;
      
      rcInputs[spikeChannel] = 1500 + (spikeDirection * spikeMagnitude);
      console.log(`📻 [SIM] RC ${spikeChannel} spike: ${rcInputs[spikeChannel]} PWM (${spikeDirection > 0 ? 'HIGH' : 'LOW'})`);
    }
    
    // ==== TIMESTAMP (possibly delayed) ====
    let timestamp = new Date();
    if (SIMULATION_CONFIG.EXTENDED_MODE && Math.random() < SIMULATION_CONFIG.TIMESTAMP_DELAY_PROBABILITY) {
      const delay = Math.random() * SIMULATION_CONFIG.TIMESTAMP_DELAY_MAX;
      timestamp = new Date(timestamp.getTime() - delay);
      console.log(`⏱️  [SIM] Delayed timestamp: -${(delay/1000).toFixed(1)}s`);
    }
    
    // ==== BUILD TELEMETRY PACKET ====
    const telemetry = {
      droneId: '1581F5BKD225A00B0C01',
      timestamp: timestamp.toISOString(),
      topic: 'simulated/telemetry',
      
      battery: {
        percentage: simulatorState.battery.percentage,
        voltage: simulatorState.battery.voltage,
        current: simulatorState.battery.current,
        temperature: simulatorState.battery.temperature,
        remaining_time: calculateRemainingFlightTime(simulatorState.battery.percentage, simulatorState.battery.current),
        health_status: simulatorState.battery.health_status,
        cycle_count: simulatorState.battery.cycleCount,
        cell_voltages: calculateCellVoltages(simulatorState.battery.percentage),
        state: getBatteryState(simulatorState.battery.percentage)
      },
      
      position: {
        latitude: latitude,
        longitude: longitude,
        accuracy: 1.5 + Math.random() * 1
      },
      
      altitude: {
        absolute: 100 + simulatorState.altitude,
        relative: simulatorState.altitude
      },
      
      speed: {
        horizontal: horizontalSpeed,
        vertical: verticalSpeed,
        total: totalSpeed
      },
      
      heading: yaw,
      
      attitude: {
        pitch: pitch,
        roll: roll,
        yaw: yaw
      },
      
      rcInputs: rcInputs,
      
      flightStatus: {
        mode: simulatorState.flightMode,
        isFlying: simulatorState.altitude > 0,
        armed: true,
        gpsSignal: Math.floor(4 + Math.random() * 2)
      },
      
      errors: [],
      warnings: []
    };
    
    // ==== VALIDATE AND ADD ALERTS ====
    const alerts = validateTelemetry(telemetry, previousTelemetry);
    telemetry.errors = alerts.filter(a => a.level === 'error' || a.level === 'critical');
    telemetry.warnings = alerts.filter(a => a.level === 'warning');
    
    // ==== SEND TELEMETRY ====
    const sendTelemetry = () => {
      latestTelemetry = telemetry;
      broadcastToWebSockets(telemetry);
    };
    
    // ==== NETWORK LATENCY ====
    if (SIMULATION_CONFIG.EXTENDED_MODE) {
      const latency = SIMULATION_CONFIG.NETWORK_LATENCY_MIN + 
                     Math.random() * (SIMULATION_CONFIG.NETWORK_LATENCY_MAX - SIMULATION_CONFIG.NETWORK_LATENCY_MIN);
      setTimeout(sendTelemetry, latency);
    } else {
      sendTelemetry();
    }
    
    previousTelemetry = telemetry;
    
  }, 1000); // Update every 1 second
}

// ========================================
// MAIN APPLICATION ENTRY POINT
// ========================================
async function main() {
  console.log('🚁 Dashboard Simulator Running\n');
  
  // Step 1: Create HTTP server for dashboard
  createHTTPServer();
  
  // Step 2: Create WebSocket server for real-time updates
  createWebSocketServer();
  
  // Step 3: Authenticate with DJI Cloud API (disabled in simulator mode)
  // const accessToken = await authenticateWithDJI();
  
  // Step 4: Connect to MQTT broker and subscribe to telemetry (disabled in simulator mode)
   //connectToMQTTBroker(accessToken);
  
  // Step 5: Start simulator for testing without real drone connection
startTelemetrySimulator();
  
  console.log('🧪 Telemetry simulator updating every 1 second');
  console.log('\n✅ System fully functional in simulated mode');
  console.log('📊 Dashboard ready at: http://localhost:3000');
  console.log('🌐 Open browser to view live telemetry dashboard\n');
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down gracefully...');
  
  if (mqttClient) {
    mqttClient.end();
  }
  
  connectedWebSockets.forEach(ws => ws.close());
  
  process.exit(0);
});

// Start the application
main().catch(error => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
