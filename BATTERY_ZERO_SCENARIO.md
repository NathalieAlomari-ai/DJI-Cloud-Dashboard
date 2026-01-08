# Battery Zero Scenario

## Overview
The Battery Zero scenario simulates a catastrophic battery failure where the drone's battery instantly depletes to 0%. This tests the dashboard's ability to handle critical battery alerts while maintaining normal operation of other telemetry systems.

## Features

### Battery Behavior
- **Instant Depletion**: Battery percentage drops from current level to 0% immediately
- **Voltage Update**: Battery voltage drops to cutoff level (19.8V, or 3.3V per cell)
- **Capacity**: Remaining capacity set to 0 mAh
- **Health Status**: Automatically set to `CRITICAL`

### Alert Generation
- **Alert Level**: Critical
- **Message**: "Critical: Battery depleted"
- **Timing**: Sent immediately when scenario triggers

### Normal Operations Maintained
✅ **GPS/Position**: Continues updating normally  
✅ **Attitude (IMU)**: Pitch, roll, yaw remain stable  
✅ **RC Inputs**: All control channels function normally  
✅ **Flight Mode**: No changes to flight mode  
✅ **Speed/Altitude**: Continue normal simulation

## Implementation Details

### Configuration
Located in `index.js` → `SIMULATION_CONFIG`:
```javascript
BATTERY_ZERO_SCENARIO_ENABLED: false  // Set to true to trigger
```

### Trigger Mechanism
The scenario checks on each telemetry update (every 1 second). When enabled:
1. Sets battery percentage to 0%
2. Updates voltage to cutoff (3.3V/cell × 6 cells = 19.8V)
3. Sets remaining capacity to 0 mAh
4. Sets health status to CRITICAL
5. Logs: `🔋 [SIM] Battery sudden drop: -100%`
6. Broadcasts critical alert to all connected WebSocket clients
7. Auto-disables to prevent repeated triggering

### Console Output
Expected log message:
```
🔋 [SIM] Battery sudden drop: -100%
```

## Usage

### Method 1: Manual Configuration
1. Open `index.js`
2. Find `BATTERY_ZERO_SCENARIO_ENABLED: false`
3. Change to `BATTERY_ZERO_SCENARIO_ENABLED: true`
4. Save and restart the server
5. Scenario triggers on next telemetry cycle

### Method 2: Trigger Script (Recommended)
```bash
node trigger-battery-zero.js
```

The trigger script automatically:
- Enables the scenario in the configuration
- Provides status feedback
- Shows expected console output
- Reminds you about auto-disable behavior

## Testing Checklist

- [ ] Battery percentage drops to 0%
- [ ] Battery voltage shows ~19.8V (cutoff)
- [ ] Critical alert appears on dashboard
- [ ] Alert message reads "Critical: Battery depleted"
- [ ] Console shows: `[SIM] Battery sudden drop: -100%`
- [ ] GPS coordinates continue updating
- [ ] Attitude (pitch/roll/yaw) remains stable
- [ ] RC inputs continue functioning
- [ ] Flight mode unchanged
- [ ] Scenario auto-disables after one trigger

## Integration with Extended Simulation

This scenario works alongside other Extended Mode features:
- Network latency and packet loss still apply
- GPS jumps continue (if enabled)
- RC spikes can still occur
- Timestamp delays may happen
- Other sensor errors function normally

The Battery Zero scenario overrides normal battery drain physics and random battery drops while active.

## Recovery

After the scenario triggers:
1. It automatically disables itself
2. Normal battery simulation does NOT resume (battery stays at 0%)
3. To reset: restart the server (battery resets to initial 100%)
4. To trigger again: re-enable the scenario flag

## Technical Notes

- **Execution Priority**: Battery Zero scenario executes before normal battery drops
- **One-Time Trigger**: Auto-disables to prevent spam
- **Thread Safety**: Runs in main simulation loop (no concurrency issues)
- **WebSocket Broadcast**: Alert sent to all connected clients simultaneously
- **State Persistence**: Battery state persists until server restart
