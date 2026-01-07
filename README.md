# DJI Cloud API - Live Telemetry Dashboard

A Node.js application that connects to DJI Cloud API, subscribes to drone telemetry via MQTT, and displays real-time data in a beautiful web dashboard. Features an **Extended Simulation Mode** for operator training and stress-testing.

## 🚁 Features

### Core Features
- **Real-time Telemetry**: Connects to DJI Cloud MQTT broker to receive live drone data
- **WebSocket Streaming**: Streams telemetry to web dashboard in real-time
- **Comprehensive Data Display**:
  - Battery percentage, voltage, temperature, and state
  - GPS position (latitude, longitude) with accuracy
  - Altitude (absolute and relative)
  - Speed (horizontal, vertical, total)
  - Heading with visual compass
  - Attitude (pitch, roll, yaw)
  - RC inputs and signal strength
  - Flight status, mode, and armed state
- **Beautiful Dashboard**: Modern, responsive web interface with live alert panel

### 🧪 Extended Simulation Mode
Advanced simulation mode for operator training and system stress-testing with realistic failure scenarios:

#### Network Failures
- **Packet Loss**: 5% random packet drops
- **Network Latency**: Variable delays (50ms - 1000ms)
- **Temporary Disconnections**: 5-10 second connection blackouts

#### GPS/Position Anomalies
- **GPS Jumps**: Random position jumps (5-10 meters)
- **Position Validation**: Haversine distance calculations with alerts

#### Battery Issues
- **Sudden Battery Drops**: 5-15% instant drops
- **Critical Battery Alerts**: Warnings below 20%

#### Sensor Failures
- **Invalid IMU Readings**: Out-of-range pitch/roll/yaw values
- **Sensor Validation**: Extreme attitude detection (>45°)

#### Flight Dynamics
- **Mode Transitions**: Random flight mode changes (P-GPS, ATTI, MANUAL, SPORT)
- **Speed Anomalies**: Alerts for speeds >25 m/s
- **Altitude Range Monitoring**: Warnings for altitude <10m or >200m

#### Data Quality
- **Timestamp Delays**: Historical data up to 5 seconds old
- **GPS Signal Degradation**: Low satellite count detection

#### Real-time Alerts
- Color-coded alert panel (Critical, Error, Warning, Info)
- Auto-dismissing notifications with timestamps
- Visual indicators for all anomalies

## 📋 Prerequisites

- **Node.js**: Version 16.x or higher
- **npm**: Comes with Node.js
- **DJI Drone**: Matrice 4E (or compatible model)
- **DJI Pilot 2 Smart Controller**: Connected to the internet
- **DJI Cloud API Credentials**: App Key and App License

## 🔧 Installation

### 1. Clone or navigate to the project directory

```bash
cd DJI-Cloud-Dashboard
```

### 2. Install dependencies

```bash
npm install
```

This will install:
- `mqtt` - MQTT client for DJI Cloud broker
- `ws` - WebSocket server for real-time dashboard updates
- `express` - HTTP server for dashboard
- `axios` - HTTP client for DJI API authentication

## 🔐 Configuration

Your credentials are already configured in `credentials.json`:

```json
{
  "apiKey": "19053b0fb150c579e2a9fa658fea61f",
  "appLicense": "oRKJEa5CAgnnrx81Y6dShXWEuzeP7Z4bTEqzkJA8hgpNTlazuuMFL0nEJbyjMfkFFs7AXHuASw0eYKy2W04DB5aury5YxQubmi9dy7UyLBnxWJbZ5Nd0WJl+dSg4NfcMxolaRClNh0Xp9FZu2rzXJUJQnw8/w3jlADp1gJwHRVQ="
}
```

**⚠️ Security Note**: Never commit `credentials.json` to public repositories!

## 🚀 Running the Application

### Start the server

```bash
npm start
```

Or directly:

```bash
node index.js
```

### Expected output

```
🚁 Starting DJI Cloud Dashboard Application...

🌐 HTTP server running on http://localhost:3000
📊 Dashboard available at http://localhost:3000
🌐 WebSocket server running on ws://localhost:8080
🔐 Authenticating with DJI Cloud API...
✅ Authentication successful!
🔌 Connecting to DJI Cloud MQTT Broker...
✅ Connected to DJI Cloud MQTT Broker!
📡 Subscribed to topic: thing/product/+/osd
📡 Subscribed to topic: thing/product/+/state
📡 Subscribed to topic: sys/product/+/status
📡 Subscribed to topic: thing/product/+/requests
🧪 Starting telemetry simulator (for testing)...

✅ Application started successfully!
================================================
📊 Open your browser to: http://localhost:3000
================================================
```

### Access the dashboard

Open your web browser and navigate to:
```
http://localhost:3000
```

## 📊 Dashboard Features

The web dashboard displays:

1. **Connection Status**: Shows if WebSocket is connected
2. **Battery Card**: 
   - Percentage with visual bar
   - State (Excellent/Good/Fair/Low/Critical)
   - Voltage and temperature
3. **Altitude Card**: Relative and absolute altitude
4. **Speed Card**: Horizontal, vertical, and total speed
5. **Heading Card**: Compass visualization
6. **Position Card**: GPS coordinates with Google Maps link
7. **Flight Status**: Mode, flying state, armed state, GPS signal
8. **Raw JSON**: Complete telemetry data in JSON format

## 🧪 Simulation Modes

The application includes two simulation modes:

### **Basic Mode** (Smooth Telemetry)
- Generates clean, realistic telemetry data
- No anomalies or failures
- Ideal for UI testing and demonstrations
- Default startup mode

### **Extended Mode** (Stress Testing)
Enables realistic failure scenarios for operator training:

**How to enable:**
1. Open dashboard at http://localhost:3000
2. Click the toggle switch in "Simulation Control" panel
3. Watch the console and dashboard for simulated failures

**What Extended Mode simulates:**
- 📉 **5% Packet Loss**: Random telemetry drops
- ⏱️ **Network Latency**: 50ms-1s variable delays
- ⚠️ **Disconnections**: 5-10s temporary blackouts
- 📍 **GPS Jumps**: 5-10m random position errors
- 🔋 **Battery Drops**: Sudden 5-15% decreases
- ⚙️ **Invalid Sensors**: Out-of-range IMU readings
- ✈️ **Mode Changes**: Random flight mode transitions
- 🕐 **Timestamp Delays**: Historical data simulation

**Alert System:**
- Real-time color-coded alerts appear in the top-right panel
- Severity levels: Critical (red), Error (orange), Warning (yellow), Info (blue)
- Auto-dismisses after 10 seconds
- Tracks battery state, GPS anomalies, sensor errors, connection issues

**API Endpoints:**
```bash
# Get current simulation config
GET http://localhost:3000/api/simulation/config

# Toggle Extended Mode
POST http://localhost:3000/api/simulation/toggle
```

## 🔌 Connecting to Real Drone

### Prerequisites:
1. Matrice 4E drone powered on
2. Pilot 2 Smart Controller connected to internet
3. Drone registered in DJI Cloud account
4. Drone must be linked to your App Key

### Steps:
1. Ensure drone is connected and online in DJI Pilot 2 app
2. Disable the simulator in `index.js`:
   - Find line ~250: `startTelemetrySimulator();`
   - Comment it out: `// startTelemetrySimulator();`
   - Uncomment MQTT connection: `connectToMQTTBroker();`
3. Restart the application: `node index.js`
4. The app will automatically subscribe to your drone's telemetry topics
5. Open dashboard to see live data

## 📡 MQTT Topics

The application subscribes to these DJI Cloud MQTT topics:

- `thing/product/+/osd` - Onboard telemetry data
- `thing/product/+/state` - Device state
- `sys/product/+/status` - System status
- `thing/product/+/requests` - Commands/requests

**Note**: The `+` wildcard matches any drone serial number.

## 📝 Sample Telemetry JSON

```json
{
  "timestamp": "2026-01-01T12:00:00.000Z",
  "topic": "thing/product/ABC123/osd",
  "battery": {
    "percentage": 85.5,
    "voltage": 22.2,
    "temperature": 28.5,
    "state": "EXCELLENT"
  },
  "position": {
    "latitude": 37.7749,
    "longitude": -122.4194,
    "accuracy": 1.5
  },
  "altitude": {
    "absolute": 150.5,
    "relative": 50.5
  },
  "speed": {
    "horizontal": 8.2,
    "vertical": 0.5,
    "total": 8.22
  },
  "heading": 180,
  "flightStatus": {
    "mode": "P-GPS",
    "isFlying": true,
    "armed": true,
    "gpsSignal": 5
  }
}
```

## 🛠️ Troubleshooting

### Port already in use
If port 3000 or 8080 is already in use:
1. Edit `index.js` lines 17-18 to change ports
2. Update WebSocket URL in `public/index.html` WebSocket connection

### MQTT connection failed
- Verify credentials in `credentials.json`
- Check internet connection
- Ensure DJI Cloud API account is active
- Check DJI Cloud API status

### No telemetry data
- Ensure drone is powered on and connected
- Verify drone is registered in your DJI Cloud account
- Check drone is linked to your App Key
- Enable simulator mode for testing

### Dashboard not loading
- Ensure HTTP server started successfully (check console)
- Try accessing `http://127.0.0.1:3000` instead
- Check browser console for errors (F12)

### Simulation not showing failures
- Ensure Extended Mode is enabled (toggle in dashboard)
- Check console output for [SIM] messages
- Failures are probabilistic - wait 30-60 seconds
- Battery drops may not be visible if battery is at minimum (5%)

## ⚙️ Simulation Configuration

You can customize the Extended Simulation Mode by editing `SIMULATION_CONFIG` in [index.js](index.js#L35):

```javascript
const SIMULATION_CONFIG = {
  EXTENDED_MODE: true,              // Toggle Extended Mode on/off
  
  // Network Parameters
  NETWORK_LATENCY_MIN: 50,          // Minimum latency (ms)
  NETWORK_LATENCY_MAX: 1000,        // Maximum latency (ms)
  PACKET_LOSS_RATE: 0.05,           // 5% packet loss
  DISCONNECT_PROBABILITY: 0.01,     // 1% chance per update
  DISCONNECT_DURATION_MIN: 5000,    // 5 seconds minimum
  DISCONNECT_DURATION_MAX: 10000,   // 10 seconds maximum
  
  // GPS/Position Parameters
  GPS_JUMP_PROBABILITY: 0.02,       // 2% chance per update
  GPS_JUMP_DISTANCE_MIN: 5,         // 5 meters minimum
  GPS_JUMP_DISTANCE_MAX: 10,        // 10 meters maximum
  
  // Battery Parameters
  BATTERY_DROP_PROBABILITY: 0.01,   // 1% chance per update
  BATTERY_DROP_AMOUNT_MIN: 5,       // 5% minimum drop
  BATTERY_DROP_AMOUNT_MAX: 15,      // 15% maximum drop
  
  // Sensor Parameters
  INVALID_SENSOR_PROBABILITY: 0.03, // 3% chance per update
  
  // Flight Mode Parameters
  MODE_TRANSITION_PROBABILITY: 0.005, // 0.5% chance per update
  
  // Timestamp Parameters
  TIMESTAMP_DELAY_PROBABILITY: 0.02, // 2% chance per update
  TIMESTAMP_DELAY_MAX: 5000         // Up to 5 seconds old
};
```

**Validation Thresholds** (alerts generated when exceeded):
- Battery < 20%
- GPS jump > 15m between updates
- Altitude < 10m or > 200m
- Speed > 25 m/s
- Pitch/Roll > 45°
- GPS satellites < 4

## 📚 API Documentation

- **DJI Cloud API**: https://developer.dji.com/doc/cloud-api-tutorial/en/
- **MQTT Protocol**: https://mqtt.org/
- **WebSocket API**: https://developer.mozilla.org/en-US/docs/Web/API/WebSocket

## 🔒 Security Best Practices

1. **Never commit credentials** to version control
2. Use environment variables for production
3. Add `credentials.json` to `.gitignore`
4. Use SSL/TLS for production deployments
5. Implement authentication for dashboard access

## 📄 File Structure

```
DJI-Cloud-Dashboard/
├── index.js              # Main Node.js server
├── package.json          # Dependencies and scripts
├── credentials.json      # DJI Cloud API credentials
├── public/
│   └── index.html        # Web dashboard
└── README.md            # This file
```

## 🤝 Support

For DJI Cloud API support:
- DJI Developer Forum: https://sdk-forum.dji.net/
- DJI Support: https://www.dji.com/support

## 📝 License

ISC

## 🎯 Future Enhancements

- [ ] Video streaming integration
- [ ] Flight path recording and playback
- [ ] Mission planning interface
- [ ] Multi-drone support
- [ ] Data logging to database
- [ ] Alert system for low battery
- [ ] Mobile-responsive design improvements

---

**Built with ❤️ for DJI Matrice 4E**
