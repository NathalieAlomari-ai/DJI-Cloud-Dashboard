/**
 * Battery Zero Scenario Trigger
 * 
 * This script enables the Battery Zero scenario in the running dashboard.
 * It sends a command to instantly drop battery to 0% while keeping all other
 * telemetry (GPS, Attitude, RC inputs) functioning normally.
 * 
 * Usage: node trigger-battery-zero.js
 */

const fs = require('fs');
const path = require('path');

console.log('🔋 Triggering Battery Zero Scenario...\n');

// Read the index.js file
const indexPath = path.join(__dirname, 'index.js');
let content = fs.readFileSync(indexPath, 'utf8');

// Check if scenario is already enabled
if (content.includes('BATTERY_ZERO_SCENARIO_ENABLED: true')) {
  console.log('⚠️  Battery Zero scenario is already enabled!');
  console.log('   Restart the server to trigger it again.\n');
  process.exit(0);
}

// Enable the scenario
content = content.replace(
  'BATTERY_ZERO_SCENARIO_ENABLED: false',
  'BATTERY_ZERO_SCENARIO_ENABLED: true'
);

// Write back
fs.writeFileSync(indexPath, content, 'utf8');

console.log('✅ Battery Zero scenario ENABLED');
console.log('   Battery will drop to 0% on next update cycle');
console.log('   Alert: "Critical: Battery depleted" will be generated');
console.log('   GPS, Attitude, and RC inputs will remain NORMAL');
console.log('\n📊 Monitor the dashboard and console logs:\n');
console.log('   Expected log: [SIM] Battery sudden drop: -100%\n');
console.log('💡 To reset, restart the server (the scenario auto-disables after triggering)\n');
