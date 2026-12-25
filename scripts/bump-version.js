const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const pkgPath = path.join(rootDir, 'package.json');
const appJsonPath = path.join(rootDir, 'app.json');
const gradlePath = path.join(rootDir, 'android', 'app', 'build.gradle');

function bumpPatch(versionStr) {
  const parts = String(versionStr || '1.0.0').trim().split('.');
  const major = Number(parts[0]) || 1;
  const minor = Number(parts[1]) || 0;
  const patch = (Number(parts[2]) || 0) + 1;
  return `${major}.${minor}.${patch}`;
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
let gradle = fs.readFileSync(gradlePath, 'utf8');

const currentVersion = appJson.expo?.version || pkg.version || '1.0.0';
const nextVersion = bumpPatch(currentVersion);

const gradleCodeMatch = gradle.match(/versionCode\s+(\d+)/);
const currentCode = Number(appJson.expo?.android?.versionCode || (gradleCodeMatch && gradleCodeMatch[1]) || 1);
const nextCode = currentCode + 1;

// 1. Update package.json
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

// 2. Update app.json (keep iOS buildNumber synced with Android versionCode)
appJson.expo = appJson.expo || {};
appJson.expo.version = nextVersion;
appJson.expo.ios = appJson.expo.ios || {};
appJson.expo.ios.buildNumber = String(nextCode);
appJson.expo.android = appJson.expo.android || {};
appJson.expo.android.versionCode = nextCode;
fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n', 'utf8');

// 3. Update android/app/build.gradle
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${nextCode}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${nextVersion}"`);
fs.writeFileSync(gradlePath, gradle, 'utf8');

console.log(`Bumped version: v${currentVersion} (Build ${currentCode}) -> v${nextVersion} (Build ${nextCode})`);
