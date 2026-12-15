@echo off
setlocal

echo === Setting Gradle user home ===
set "GRADLE_USER_HOME=D:\Movies and Web se\android-env\gradle"

echo === Changing to project directory ===
cd /d "D:\Movies and Web se\niyansh-mobile\android"

echo === Checking keystore SHA-1 ===
keytool -list -v -keystore "niyansh-upload.keystore" -storepass niyansh2024 -alias niyansh-upload

echo === Building release APK and AAB ===
call gradlew.bat assembleRelease bundleRelease --no-daemon -x lint

echo === Copying outputs ===
if exist "D:\Movies and Web se\niyansh-mobile\android\app\build\outputs\apk\release\app-release.apk" (
    copy "D:\Movies and Web se\niyansh-mobile\android\app\build\outputs\apk\release\app-release.apk" "D:\Movies and Web se\niyansh-mobile\niyansh-pharma.apk"
    echo Copied APK to D:\Movies and Web se\niyansh-mobile\niyansh-pharma.apk
) else (
    echo ERROR: APK not found!
)

if exist "D:\Movies and Web se\niyansh-mobile\android\app\build\outputs\bundle\release\app-release.aab" (
    copy "D:\Movies and Web se\niyansh-mobile\android\app\build\outputs\bundle\release\app-release.aab" "D:\Movies and Web se\niyansh-mobile\niyansh-pharma-release.aab"
    echo Copied AAB to D:\Movies and Web se\niyansh-mobile\niyansh-pharma-release.aab
) else (
    echo ERROR: AAB not found!
)

echo === Build complete ===