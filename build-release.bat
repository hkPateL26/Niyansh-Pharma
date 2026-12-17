@echo off
setlocal

echo === Cleaning up existing subst drives ===
subst N: /D 2>nul
subst M: /D 2>nul

echo === Creating subst drives ===
subst N: "D:\Movies and Web se\niyansh-mobile"
subst M: "D:\Movies and Web se\android-env"

echo === Setting Gradle user home ===
set GRADLE_USER_HOME=M:\gradle

echo === Changing to N:\android ===
cd /d N:\android

echo === Checking keystore SHA-1 ===
keytool -list -v -keystore niyansh-upload.keystore -storepass niyansh2024 -alias niyansh-upload

echo === Building release APK and AAB ===
call gradlew.bat assembleRelease bundleRelease --no-daemon -x lint

echo === Copying outputs ===
if exist "N:\android\app\build\outputs\apk\release\app-release.apk" (
    copy "N:\android\app\build\outputs\apk\release\app-release.apk" "N:\niyansh-pharma.apk"
    echo Copied APK to N:\niyansh-pharma.apk
) else (
    echo ERROR: APK not found!
)

if exist "N:\android\app\build\outputs\bundle\release\app-release.aab" (
    copy "N:\android\app\build\outputs\bundle\release\app-release.aab" "N:\niyansh-pharma-release.aab"
    echo Copied AAB to N:\niyansh-pharma-release.aab
) else (
    echo ERROR: AAB not found!
)

echo === Cleaning up subst drives ===
subst N: /D 2>nul
subst M: /D 2>nul

echo === Build complete ===