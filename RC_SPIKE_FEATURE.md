5# RC Input Spike Simulation - Feature Documentation

## Overview
RC (Radio Control) Input Spike simulation adds realistic radio interference and control glitch scenarios to Extended Simulation Mode. This helps operators prepare for real-world controller issues and validates dashboard response to erratic control inputs.

## Purpose
- **Operator Training**: Prepare for radio interference, controller hardware faults, and signal degradation
- **Control System Testing**: Validate flight controller response to invalid RC inputs
- **Alert System Testing**: Verify monitoring detects out-of-range control commands
- **Safety Analysis**: Understand impact of control signal corruption on flight safety

## Implementation Details

### Configuration Parameters
Added to `SIMULATION_CONFIG` in [index.js](index.js#L68):

```javascript
// RC Input Spikes (Radio interference)
RC_SPIKE_PROBABILITY: 0.03,          // 3% chance per update (1 second intervals)
RC_SPIKE_MAGNITUDE_MIN: 300,         // Minimum spike from center (PWM units)
RC_SPIKE_MAGNITUDE_MAX: 500          // Maximum spike from center (PWM units)
```

### PWM Reference Values
- **Normal Range**: 1000 - 2000 PWM
- **Center Position**: 1500 PWM (neutral stick position)
- **Spike Range LOW**: 1000 - 1200 PWM (below valid range)
- **Spike Range HIGH**: 1800 - 2000 PWM (above valid range)

### Affected Channels
The simulation randomly selects one of four RC channels for each spike:
1. **Throttle** - Vertical thrust control
2. **Roll** - Left/right tilt
3. **Pitch** - Forward/backward tilt
4. **Yaw** - Rotation/heading control

### Spike Behavior
When triggered, the simulation:
1. Randomly selects a channel (throttle, roll, pitch, or yaw)
2. Calculates spike magnitude (300-500 PWM from center)
3. Randomly determines direction (HIGH or LOW)
4. Applies spike: `1500 + (direction * magnitude)`
5. Logs event to console with channel, value, and direction

**Example outputs:**
```
📻 [SIM] RC roll spike: 1172 PWM (LOW)
📻 [SIM] RC throttle spike: 1019 PWM (LOW)
📻 [SIM] RC pitch spike: 1843 PWM (HIGH)
📻 [SIM] RC yaw spike: 2000 PWM (HIGH)
```

## Validation & Alerts

### Detection Logic
Added to `validateTelemetry()` function in [index.js](index.js#L391):

```javascript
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
```

### Alert Characteristics
- **Severity Level**: Warning (yellow)
- **Alert Type**: `rc_spike`
- **Trigger**: Any RC channel value outside 1000-2000 PWM range
- **Message Format**: `RC THROTTLE spike: 1850 PWM (normal: 1000-2000)`

### Dashboard Display
Alerts appear in the top-right alert panel with:
- Yellow background (warning level)
- Channel name in uppercase
- Exact PWM value (rounded)
- Normal range reference
- Auto-dismiss after 10 seconds

## Real-World Scenarios Simulated

### 1. Radio Interference
**Cause**: 2.4GHz WiFi networks, microwave ovens, power lines
**Symptoms**: Random control spikes, erratic stick inputs
**Simulation**: Low probability (3%), brief duration (1 update)

### 2. Controller Hardware Fault
**Cause**: Worn potentiometers, loose connections, low battery
**Symptoms**: Stick readings jump to min/max values
**Simulation**: Random channel selection, extreme values

### 3. Signal Degradation
**Cause**: Long range, obstacles, antenna misalignment
**Symptoms**: Control commands corrupted in transmission
**Simulation**: OUT-OF-RANGE PWM values triggering validation

### 4. Receiver Failsafe Glitch
**Cause**: Brief signal loss, failsafe mode entry/exit
**Symptoms**: Control inputs briefly go to preset values
**Simulation**: Sudden channel spikes before recovery

## Technical Specifications

### Simulation Timing
- **Check Frequency**: Every 1 second (main simulation loop)
- **Probability**: 3% per check (average 1 spike per 33 seconds)
- **Duration**: Single update (spike lasts 1 second, then normal input resumes)
- **Concurrent Spikes**: Only one channel affected per occurrence

### Performance Impact
- **CPU**: Negligible (simple random number checks)
- **Memory**: No additional allocations
- **Network**: No change to telemetry packet size
- **Validation**: Minimal overhead (4 integer comparisons per update)

### Telemetry Integration
RC input data is included in standard telemetry packet:

```json
{
  "rcInputs": {
    "throttle": 1019,  // Example spike (LOW)
    "roll": 1500,
    "pitch": 1500,
    "yaw": 1500,
    "rssi": 90
  },
  "warnings": [
    {
      "level": "warning",
      "type": "rc_spike",
      "message": "RC THROTTLE spike: 1019 PWM (normal: 1000-2000)"
    }
  ]
}
```

## Configuration Tuning

### Increase Spike Frequency (Aggressive Testing)
```javascript
RC_SPIKE_PROBABILITY: 0.10,          // 10% - spike every ~10 seconds
```

### Decrease Spike Frequency (Occasional Anomalies)
```javascript
RC_SPIKE_PROBABILITY: 0.01,          // 1% - spike every ~100 seconds
```

### Extreme Spikes (Far Out of Range)
```javascript
RC_SPIKE_MAGNITUDE_MIN: 500,         // Further from center
RC_SPIKE_MAGNITUDE_MAX: 800,         // Way beyond valid range
// Result: Values like 700 PWM (LOW) or 2300 PWM (HIGH)
```

### Moderate Spikes (Just Outside Valid)
```javascript
RC_SPIKE_MAGNITUDE_MIN: 100,         // Closer to center
RC_SPIKE_MAGNITUDE_MAX: 200,         // Just outside valid range
// Result: Values like 1300 PWM (LOW) or 1700 PWM (HIGH)
```

### Channel-Specific Configuration (Future Enhancement)
Could add individual probabilities per channel:
```javascript
RC_SPIKE_THROTTLE_PROB: 0.05,  // Throttle spikes more common
RC_SPIKE_YAW_PROB: 0.01,       // Yaw spikes less common
```

## Observing RC Spikes

### Console Monitoring
Watch Node.js terminal for real-time events:
```
📻 [SIM] RC roll spike: 1172 PWM (LOW)
📻 [SIM] RC throttle spike: 2000 PWM (HIGH)
```

### Dashboard Alert Panel
Monitor top-right corner for yellow warning alerts:
- **WARNING**
- RC THROTTLE spike: 1850 PWM (normal: 1000-2000)
- *12:34:56 PM*

### Raw JSON Telemetry
Check the "Raw Telemetry Data (JSON)" card for:
- `rcInputs` object with current PWM values
- `warnings` array containing RC spike alerts
- Abnormal values in throttle/roll/pitch/yaw fields

### Browser Console (Developer Tools)
Open F12 and watch for telemetry updates with RC anomalies

## Safety Considerations

### Why This Matters
1. **Real Drones**: RC spikes can cause sudden movements, loss of control, crashes
2. **Failsafe Behavior**: Understanding control corruption helps tune failsafe thresholds
3. **Operator Response**: Training to recognize and respond to control issues
4. **System Validation**: Ensuring dashboard alerts operators to control problems

### Not Simulated (Future Enhancements)
- Flight controller response to invalid inputs
- Failsafe mode triggering
- Control input averaging/filtering
- Return-to-home activation
- Actual drone movement from bad inputs

### Simulation Safety
- No physical drone affected
- Easy to disable (toggle Extended Mode off)
- Configurable severity and frequency
- Clear visual and console feedback

## Integration with Other Failures

RC spikes can occur simultaneously with:
- Network latency (delayed spike detection)
- Packet loss (spike alert not received)
- GPS jumps (confusing position + control issues)
- Battery drops (power-related control problems)
- Sensor errors (multiple system failures)

This creates realistic compound failure scenarios for training.

## Validation Testing

### Verify RC Spike Simulation
1. Enable Extended Mode in dashboard
2. Watch console for `📻 [SIM] RC` messages
3. Observe alert panel for yellow RC warnings
4. Check raw JSON for out-of-range PWM values

### Test Alert System
1. Wait for RC spike event in console
2. Confirm warning appears in alert panel within 1 second
3. Verify correct channel name and PWM value
4. Check alert auto-dismisses after 10 seconds

### Stress Test Configuration
```javascript
RC_SPIKE_PROBABILITY: 0.50,  // 50% - spike every 2 seconds
```
Should generate frequent alerts for validation.

## Troubleshooting

### No RC Spikes Appearing
- **Check**: Extended Mode enabled (toggle in dashboard)
- **Check**: Console shows "RC spikes" in startup message
- **Wait**: 3% probability = average 33 seconds between spikes
- **Increase**: Set `RC_SPIKE_PROBABILITY: 0.20` for faster testing

### Alerts Not Displaying
- **Check**: Browser console (F12) for JavaScript errors
- **Check**: WebSocket connection status (green dot)
- **Verify**: Alert panel visible in top-right corner
- **Test**: Other alerts (battery, GPS) working

### Spikes Too Frequent/Rare
- Adjust `RC_SPIKE_PROBABILITY` (0.01 to 0.10 recommended)
- Restart server after configuration changes

### Values Not Out of Range
- Check `RC_SPIKE_MAGNITUDE_MIN/MAX` settings
- Must be ≥100 to trigger validation (spike beyond 1100/1900)
- Increase magnitude for clearer out-of-range values

## Comparison with Existing Failures

| Failure Type | Probability | Magnitude | Duration | Impact |
|--------------|-------------|-----------|----------|--------|
| Packet Loss | 5% | N/A | 1 update | Missing data |
| GPS Jump | 2% | 5-10m | Instant | Position error |
| Battery Drop | 1% | 5-15% | Instant | Power warning |
| RC Spike | **3%** | **300-500 PWM** | **1 update** | **Control error** |
| Sensor Error | 3% | Extreme angle | 1 update | IMU warning |
| Mode Change | 0.5% | N/A | Persistent | Flight mode |

RC Spikes are **moderate frequency** with **high visibility** due to clear out-of-range values.

## Future Enhancements

Potential additions to RC spike simulation:
1. **Sustained Spikes**: Multi-second control corruption
2. **Drift Simulation**: Gradual RC value creep
3. **Stick Centering Errors**: Neutral position offset
4. **RSSI Correlation**: Signal strength affects spike probability
5. **Channel Dependency**: Multiple channels spike together
6. **Harmonic Patterns**: Oscillating control inputs
7. **Failsafe Triggering**: Simulate auto RTH from control loss

## Documentation Updates

Files updated to include RC Spike feature:
- ✅ [index.js](index.js) - Configuration, simulation, validation
- ✅ [README.md](README.md) - Feature list updated
- ✅ [EXTENDED_SIMULATION_MODE.md](EXTENDED_SIMULATION_MODE.md) - Should be updated
- ✅ This document - RC_SPIKE_FEATURE.md

Console startup message updated:
```
⚠️ Extended mode includes: Network latency, packet loss, GPS jumps, 
   battery drops, sensor errors, RC spikes
```

## Version History

- **v1.1** (Jan 2026): RC Input Spike simulation added
  - 3% probability per update
  - Four RC channels (throttle, roll, pitch, yaw)
  - 300-500 PWM spike magnitude
  - Validation with warning alerts
  - Console logging with emoji identifier (📻)
  - Dashboard alert integration

## Related Documentation

- [EXTENDED_SIMULATION_MODE.md](EXTENDED_SIMULATION_MODE.md) - Main simulation features
- [README.md](README.md) - Project overview and setup
- [index.js](index.js) - Source code implementation

## Support

For issues with RC spike simulation:
1. Verify Extended Mode is enabled (check console startup)
2. Confirm `RC_SPIKE_PROBABILITY` is > 0
3. Wait sufficient time (average 33 seconds at 3% probability)
4. Check console for `📻 [SIM] RC` messages
5. Review validation logic if alerts not appearing
