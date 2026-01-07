# Extended Simulation Mode - Feature Documentation

## Overview
Extended Simulation Mode is an advanced training and testing feature that simulates realistic failure scenarios and edge cases for UAV operators and system testing.

## Purpose
- **Operator Training**: Prepare operators for real-world anomalies and failures
- **System Stress Testing**: Validate dashboard behavior under adverse conditions
- **Alert System Validation**: Test monitoring and alerting capabilities
- **Data Quality Assessment**: Understand impact of degraded telemetry

## Architecture

### Backend Components (`index.js`)

#### 1. Configuration System
```javascript
SIMULATION_CONFIG = {
  EXTENDED_MODE: boolean,
  // Network, GPS, Battery, Sensor, Flight Mode, Timestamp parameters
}
```

#### 2. Simulator State Tracking
```javascript
simulatorState = {
  isDisconnected: boolean,
  lastPosition: {lat, lon},
  batteryLevel: number,
  altitude: number,
  direction: number,
  flightMode: string,
  alerts: array
}
```

#### 3. Core Functions
- `calculateDistance(lat1, lon1, lat2, lon2)` - Haversine formula for GPS validation
- `validateTelemetry(telemetry, previousTelemetry)` - Alert generation engine
- `startTelemetrySimulator()` - Main simulation loop with failure injection

#### 4. REST API Endpoints
- `GET /api/simulation/config` - Retrieve current configuration
- `POST /api/simulation/toggle` - Toggle Extended Mode on/off
- `GET /health` - System health with simulation status

### Frontend Components (`index.html`)

#### 1. Alert Panel System
- Fixed position (top-right)
- Color-coded by severity (Critical, Error, Warning, Info)
- Auto-dismiss (10 seconds)
- Slide-in animation
- Maximum 10 concurrent alerts

#### 2. Simulation Control UI
- Toggle switch for Extended Mode
- Visual status indicator
- Mode description text
- API integration for mode switching

#### 3. Enhanced Dashboard
- Alert handling in `updateDashboard()`
- Toast notifications for mode changes
- Real-time error/warning display

## Failure Scenarios

### 1. Network Failures
**Packet Loss (5%)**
- Simulates: Lost UDP/TCP packets in network transmission
- Implementation: Skip telemetry broadcast randomly
- Console: `📉 [SIM] Packet lost`
- Impact: Missing data points in dashboard

**Network Latency (50-1000ms)**
- Simulates: Variable network delays
- Implementation: `setTimeout()` wrapper on telemetry send
- Impact: Delayed telemetry updates

**Temporary Disconnection (5-10s)**
- Simulates: Complete connection loss
- Implementation: State flag + timeout restoration
- Console: `⚠️ [SIM] Connection lost for Xs`
- Alert: Critical alert on disconnect, Info alert on restore

### 2. GPS Anomalies
**GPS Jumps (5-10m)**
- Simulates: Multipath interference, satellite lock loss
- Implementation: Random polar coordinate offset
- Console: `📍 [SIM] GPS jump: Xm`
- Alert: Warning if jump exceeds 15m

**GPS Signal Degradation**
- Simulates: Low satellite count
- Implementation: Random satellite count in `flightStatus.gpsSignal`
- Alert: Warning if satellites < 4

### 3. Battery Issues
**Sudden Battery Drop (5-15%)**
- Simulates: Cold weather, high current draw, cell failure
- Implementation: Random percentage reduction
- Console: `🔋 [SIM] Battery sudden drop: -X%`
- Alert: Error if battery < 20%

### 4. Sensor Failures
**Invalid IMU Readings**
- Simulates: Sensor calibration errors, hardware faults
- Implementation: Out-of-range pitch/roll/yaw values
- Console: `⚠️ [SIM] Invalid pitch/roll/yaw reading`
- Alert: Warning if attitude > 45°

### 5. Flight Mode Transitions
**Random Mode Changes**
- Simulates: Operator mode switches, failsafe triggers
- Implementation: Cycle through ['P-GPS', 'ATTI', 'MANUAL', 'SPORT']
- Console: `✈️ [SIM] Flight mode change: X`

### 6. Timestamp Irregularities
**Delayed Timestamps (0-5s)**
- Simulates: System clock issues, buffered data replay
- Implementation: Subtract random milliseconds from current time
- Console: `⏱️ [SIM] Delayed timestamp: -Xs`

## Validation & Alert System

### Validation Engine
Located in `validateTelemetry()` function:

1. **Battery State Check**
   - Threshold: < 20%
   - Alert Level: Error
   - Message: "Critical battery level: X%"

2. **GPS Jump Detection**
   - Calculation: Haversine distance between updates
   - Threshold: > 15 meters
   - Alert Level: Warning
   - Message: "Large GPS position jump detected: Xm"

3. **Altitude Range Check**
   - Thresholds: < 10m or > 200m
   - Alert Level: Warning
   - Message: "Altitude out of normal range: Xm"

4. **Speed Validation**
   - Threshold: > 25 m/s
   - Alert Level: Warning
   - Message: "Excessive speed detected: X m/s"

5. **Attitude Validation**
   - Thresholds: Pitch/Roll > 45°
   - Alert Level: Warning
   - Message: "Extreme pitch/roll angle: X°"

6. **GPS Signal Strength**
   - Threshold: < 4 satellites
   - Alert Level: Error
   - Message: "Weak GPS signal: X satellites"

### Alert Structure
```javascript
{
  level: 'critical' | 'error' | 'warning' | 'info',
  message: string,
  timestamp: ISO 8601 string
}
```

## Usage Guide

### Enabling Extended Mode

**Via Dashboard:**
1. Open http://localhost:3000
2. Locate "Simulation Control" panel below header
3. Click toggle switch
4. Observe "Extended Mode" status and green indicator
5. Watch console for [SIM] messages
6. Monitor alert panel (top-right) for failures

**Via API:**
```bash
curl -X POST http://localhost:3000/api/simulation/toggle
```

**Via Code:**
Edit `index.js` line ~48:
```javascript
EXTENDED_MODE: true  // Set to true for Extended Mode
```

### Observing Failures

**Console Output:**
Watch Node.js terminal for real-time simulation events:
- 📉 Packet losses
- 📍 GPS jumps
- 🔋 Battery drops
- ⚠️ Invalid sensors
- ✈️ Mode changes
- ⏱️ Timestamp delays

**Dashboard Alerts:**
Monitor top-right alert panel for validation warnings:
- Critical battery (red)
- GPS anomalies (yellow)
- Speed/altitude/attitude warnings (yellow)
- Sensor errors (orange)
- Connection events (blue/red)

**Telemetry Data:**
Check raw JSON panel for:
- `errors` array: Critical/error level issues
- `warnings` array: Warning level issues
- Timestamp delays
- Mode transitions
- Sensor value anomalies

### Switching to Basic Mode

**Via Dashboard:**
Click toggle switch again - indicator turns gray

**Via API:**
Same POST request toggles mode

**Via Code:**
```javascript
EXTENDED_MODE: false
```

## Configuration Tuning

Edit `SIMULATION_CONFIG` in `index.js` to adjust failure frequencies:

**Increase Failure Rate (more aggressive testing):**
```javascript
PACKET_LOSS_RATE: 0.10,              // 10% packet loss
DISCONNECT_PROBABILITY: 0.05,        // 5% chance
GPS_JUMP_PROBABILITY: 0.05,          // 5% chance
BATTERY_DROP_PROBABILITY: 0.03,      // 3% chance
INVALID_SENSOR_PROBABILITY: 0.05,    // 5% chance
```

**Decrease Failure Rate (occasional anomalies):**
```javascript
PACKET_LOSS_RATE: 0.01,              // 1% packet loss
DISCONNECT_PROBABILITY: 0.005,       // 0.5% chance
GPS_JUMP_PROBABILITY: 0.01,          // 1% chance
BATTERY_DROP_PROBABILITY: 0.005,     // 0.5% chance
INVALID_SENSOR_PROBABILITY: 0.01,    // 1% chance
```

**Extreme Testing (maximum stress):**
```javascript
PACKET_LOSS_RATE: 0.20,              // 20% packet loss
NETWORK_LATENCY_MAX: 3000,           // 3 second delays
DISCONNECT_DURATION_MAX: 30000,      // 30 second blackouts
GPS_JUMP_DISTANCE_MAX: 50,           // 50 meter jumps
BATTERY_DROP_AMOUNT_MAX: 30,         // 30% drops
```

## Technical Details

### Haversine Distance Formula
Used for GPS jump validation:

```javascript
const R = 6371e3; // Earth radius in meters
const φ1 = lat1 * Math.PI / 180;
const φ2 = lat2 * Math.PI / 180;
const Δφ = (lat2 - lat1) * Math.PI / 180;
const Δλ = (lon2 - lon1) * Math.PI / 180;

const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
          Math.cos(φ1) * Math.cos(φ2) *
          Math.sin(Δλ/2) * Math.sin(Δλ/2);
const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
const distance = R * c; // meters
```

### Telemetry Update Cycle
- **Interval**: 1000ms (1 second)
- **Order**: State update → Failure injection → Validation → Latency → Broadcast
- **Conditional**: All failures check `EXTENDED_MODE` flag before execution

### WebSocket Protocol
- **Port**: 8080
- **Format**: JSON telemetry objects
- **Special Messages**: Alert objects with `type: 'alert'` for connection events
- **Reconnection**: Client auto-reconnects every 5 seconds on disconnect

## Best Practices

### For Operator Training
1. Start in Basic Mode to familiarize with normal telemetry
2. Enable Extended Mode and observe for 5-10 minutes
3. Practice identifying alerts and responding to failures
4. Document unexpected behaviors for review
5. Use custom configuration for specific scenario training

### For System Testing
1. Enable Extended Mode during development
2. Validate alert system responds correctly
3. Test dashboard resilience to missing data
4. Verify reconnection logic during disconnects
5. Monitor browser console for JavaScript errors

### For Demonstrations
1. Use Basic Mode for clean, predictable telemetry
2. Toggle to Extended Mode to showcase monitoring capabilities
3. Point out alert panel and console logs during failures
4. Demonstrate mode switching via toggle and API

## Maintenance

### Adding New Failure Scenarios
1. Add configuration parameters to `SIMULATION_CONFIG`
2. Implement failure logic in `startTelemetrySimulator()` loop
3. Add validation check in `validateTelemetry()` if needed
4. Update this documentation
5. Test with various probability settings

### Modifying Validation Thresholds
Edit `validateTelemetry()` function conditions:
```javascript
if (telemetry.battery.percentage < 15) {  // Changed from 20
  alerts.push({
    level: 'critical',  // Changed from 'error'
    message: `Critical battery: ${telemetry.battery.percentage.toFixed(1)}%`,
    timestamp: new Date().toISOString()
  });
}
```

## Performance Considerations

- **CPU Impact**: Minimal - calculations are simple and infrequent (1 Hz)
- **Memory**: Alert arrays capped at 10 items (auto-prune)
- **Network**: Latency simulation uses `setTimeout` (non-blocking)
- **Browser**: CSS animations use GPU acceleration

## Compatibility

- **Backend**: Node.js 16+ (async/await, ES6 features)
- **Frontend**: Modern browsers (Chrome, Firefox, Edge, Safari)
- **WebSocket**: Standard protocol, no special requirements
- **MQTT**: Compatible with live DJI MQTT mode (both can coexist)

## Future Enhancements

Potential additions:
- Mission failure scenarios (RTH, waypoint errors)
- Video stream degradation simulation
- Multiple drone simulation
- Replay mode from logged telemetry
- Custom failure scenario scripting
- Configurable validation rules via UI
- Historical alert log viewer
- Failure statistics dashboard

## Support

For issues or questions:
1. Check console output for error messages
2. Verify configuration syntax in `index.js`
3. Test with Basic Mode first to isolate issues
4. Review browser console (F12) for frontend errors
5. Ensure ports 3000 and 8080 are available

## Version History

- **v1.0** (Jan 2026): Initial Extended Simulation Mode implementation
  - 6 failure scenario categories
  - 6 validation checks
  - Real-time alert system
  - Toggle control UI
  - REST API endpoints
