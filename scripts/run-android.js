/**
 * Installs and opens the KSP Goods Shed app over USB.
 * Same flow as KSP Transport: a real installed app, not Expo Go.
 */
const { execSync, spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PACKAGE = 'com.ksp.goodsshed';
const ACTIVITY = 'com.ksp.goodsshed.MainActivity';
const ROOT = path.resolve(__dirname, '..');
const ANDROID = path.join(ROOT, 'android');
const APK_DIR = path.join(ANDROID, 'app', 'build', 'outputs', 'apk', 'debug');

const args = new Set(process.argv.slice(2));
const forceRebuild = args.has('--rebuild');
const skipLaunch = args.has('--install-only');
const startMetro = args.has('--metro');

function run(cmd, opts = {}) {
  return execSync(cmd, {
    stdio: opts.silent ? 'pipe' : 'inherit',
    encoding: 'utf8',
    shell: true,
    cwd: opts.cwd,
    env: opts.env || process.env,
  });
}

function runOut(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', shell: true }).trim();
  } catch (err) {
    return String(err.stdout || err.stderr || '').trim();
  }
}

/** The connected phone's serial, or null when no phone is connected. */
function findDevice() {
  const out = runOut('adb devices');
  const devices = out
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.endsWith('\tdevice') || /\sdevice$/.test(line));
  if (!devices.length) return null;
  const serial = devices[0].split(/\s+/)[0];
  console.log('Device:', serial);
  return serial;
}

function findApk() {
  if (!fs.existsSync(APK_DIR)) return null;
  const files = fs
    .readdirSync(APK_DIR)
    .filter((name) => name.toLowerCase().endsWith('.apk'))
    .map((name) => {
      const full = path.join(APK_DIR, name);
      return { full, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
  return files[0]?.full || null;
}

function isInstalled() {
  const out = runOut(`adb shell pm path ${PACKAGE}`);
  return /package:/.test(out);
}

function buildApk() {
  console.log('Building KSP Goods Shed (this can take several minutes)...');
  const env = {
    ...process.env,
    GRADLE_USER_HOME: path.join(process.env.USERPROFILE || process.env.HOME || '', '.gradle'),
    NODE_ENV: 'development',
  };
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  // In-process Kotlin: no separate Kotlin daemon that can crash or clash with another build.
  run(`${gradlew} assembleDebug -PreactNativeArchitectures=arm64-v8a -Pkotlin.compiler.execution.strategy=in-process`, { cwd: ANDROID, env });
}

function installApk(apkPath) {
  console.log('Installing', apkPath);
  const remote = '/data/local/tmp/ksp-goods-shed.apk';
  run(`adb push "${apkPath}" ${remote}`);
  const install = spawnSync('adb', ['shell', 'pm', 'install', '-r', '--user', '0', remote], {
    encoding: 'utf8',
  });
  const combined = `${install.stdout || ''}\n${install.stderr || ''}`;
  if (install.status !== 0 || /Failure|error/i.test(combined)) {
    console.log('pm install failed, trying adb install -r ...');
    run(`adb install -r "${apkPath}"`);
  } else {
    process.stdout.write(combined);
  }
}

function reversePorts() {
  for (const port of [8081, 4000]) {
    const result = spawnSync('adb', ['reverse', `tcp:${port}`, `tcp:${port}`], {
      encoding: 'utf8',
      timeout: 8000,
    });
    if (result.error && result.error.code === 'ETIMEDOUT') {
      console.warn(`adb reverse ${port} timed out.`);
    } else if (result.status !== 0) {
      console.warn(`adb reverse ${port} skipped:`, (result.stderr || result.stdout || '').trim());
    }
  }
}

function launch() {
  console.log('Opening KSP Goods Shed on the phone...');
  run(`adb shell am start -n ${PACKAGE}/${ACTIVITY}`);
}

async function metroRunning() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch('http://127.0.0.1:8081/status', { signal: controller.signal });
    clearTimeout(timer);
    return (await res.text()).includes('packager-status:running');
  } catch {
    return false;
  }
}

async function waitForMetro(seconds) {
  for (let i = 0; i < seconds * 2; i += 1) {
    if (await metroRunning()) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/** Ask Metro to build the bundle once, so the phone gets the latest code without waiting. */
async function warmBundle() {
  try {
    await fetch('http://127.0.0.1:8081/index.bundle?platform=android&dev=true&minify=false');
  } catch {
    // The phone will request it anyway.
  }
}

function restartApp() {
  console.log('Opening KSP Goods Shed on the phone with the latest code...');
  spawnSync('adb', ['shell', 'am', 'force-stop', PACKAGE], { encoding: 'utf8' });
  launch();
}

async function backendRunning() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch('http://127.0.0.1:4000/api/health', { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  const device = findDevice();
  if (!device) {
    // No phone: still build the APK, the same as running gradlew yourself.
    console.log('No Android phone connected. Building the APK only.');
    buildApk();
    const built = findApk();
    if (!built) {
      console.error('No debug APK found after build.');
      process.exit(1);
    }
    console.log('');
    console.log('APK ready:', built);
    console.log('To put it on the phone: connect USB, allow USB debugging, then run  npm run android');
    return;
  }
  reversePorts();

  if (!(await backendRunning())) {
    console.warn('');
    console.warn('WARNING: The backend is not running on port 4000.');
    console.warn('The app cannot log in or load data without it.');
    console.warn('Open another terminal and run:  cd backend  then  npm run dev');
    console.warn('');
  }

  let apk = findApk();
  const installed = isInstalled();
  let builtNow = false;

  if (forceRebuild || !apk) {
    buildApk();
    apk = findApk();
    builtNow = true;
  }
  if (!apk) {
    console.error('No debug APK found after build.');
    process.exit(1);
  }
  // A freshly built APK (new icon, splash, native changes) must replace the one on the phone.
  if (forceRebuild || builtNow || !installed) {
    installApk(apk);
  } else {
    console.log('KSP Goods Shed is already installed. Use npm run android:rebuild to reinstall.');
  }

  console.log('If the Wi-Fi address changes, edit CURRENT_WIFI_IP in mobile/src/api.js.');

  if (!startMetro) {
    if (!skipLaunch) launch();
    return;
  }

  // The app must open only after Metro is ready. If it opens first, it silently
  // falls back to the old code built into the APK.
  if (await metroRunning()) {
    console.log('App server (Metro) is already running in another terminal. Using it.');
    await warmBundle();
    if (!skipLaunch) restartApp();
    return;
  }

  console.log('Starting the app server. Keep this terminal open.');
  const expoBin = path.join(ROOT, 'node_modules', 'expo', 'bin', 'cli');
  const child = spawn(process.execPath, [expoBin, 'start', '--localhost'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  child.on('exit', (code) => process.exit(code || 0));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => child.kill(signal));
  }

  if (!(await waitForMetro(120))) {
    console.error('App server did not start within 2 minutes. Check the messages above.');
    return;
  }
  await warmBundle();
  if (!skipLaunch) restartApp();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
