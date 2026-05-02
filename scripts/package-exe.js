const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('📦 Starting packaging process...');

const rootDir = path.join(__dirname, '..');
const backendDir = path.join(rootDir, 'backend');
const outDir = path.join(rootDir, 'release');

// Ensure release directory exists
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir);
}

try {
  // We use npx to run @yao-pkg/pkg targeting the backend directory
  console.log('🔨 Running @yao-pkg/pkg...');
  execSync('npx @yao-pkg/pkg . --out-path ../release', {
    cwd: backendDir,
    stdio: 'inherit'
  });

  console.log('✅ Packaging complete!');
  console.log(`Executable is located in: ${outDir}`);
} catch (error) {
  console.error('❌ Packaging failed:', error.message);
  process.exit(1);
}
