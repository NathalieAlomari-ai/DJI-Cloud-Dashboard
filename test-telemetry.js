/**
 * Test script to display simulated telemetry data
 * This shows what the simulator generates every second
 */

console.log('🧪 Simulated Telemetry Stream (1-second intervals)\n');
console.log('='.repeat(70));

let altitude = 0;
let direction = 1;
let count = 0;

const interval = setInterval(() => {
  count++;
  
  // Generate simulated telemetry (same logic as in index.js)
  altitude += direction * 0.5;
  if (altitude > 100) direction = -1;
  if (altitude < 0) direction = 1;
  
  const simulatedTelemetry = {
    timestamp: new Date().toISOString(),
    topic: 'simulated/telemetry',
    battery: {
      percentage: (75 + Math.random() * 10).toFixed(2),
      voltage: 22.2,
      temperature: (25 + Math.random() * 5).toFixed(1),
      state: 'GOOD'
    },
    position: {
      latitude: (37.7749 + (Math.random() - 0.5) * 0.001).toFixed(6),
      longitude: (-122.4194 + (Math.random() - 0.5) * 0.001).toFixed(6),
      accuracy: 1.5
    },
    altitude: {
      absolute: (100 + altitude).toFixed(1),
      relative: altitude.toFixed(1)
    },
    speed: {
      horizontal: (5 + Math.random() * 3).toFixed(2),
      vertical: (direction * 0.5).toFixed(2),
      total: 5.5
    },
    heading: Math.round((Date.now() / 100) % 360),
    flightStatus: {
      mode: 'P-GPS',
      isFlying: altitude > 0,
      armed: true,
      gpsSignal: 5
    }
  };
  
  console.log(`\n📊 Telemetry Update #${count} - ${new Date().toLocaleTimeString()}`);
  console.log(JSON.stringify(simulatedTelemetry, null, 2));
  console.log('='.repeat(70));
  
  // Stop after 5 samples
  if (count >= 5) {
    console.log('\n✅ Sample telemetry stream complete!');
    console.log('💡 In the real application, this continues every second indefinitely.');
    clearInterval(interval);
    process.exit(0);
  }
}, 1000);
