# Kuvend Biznes — Aplikacioni Mobil (React Native / Expo)

Ky është aplikacioni mobil për **pronarët e bizneseve** të platformës **Kuvend**, i ndërtuar me **Expo / React Native**, me të dhënat e projektit **Firebase / Firestore** tashmë të plotësuara në `.env`, **njoftime Push (FCM / Expo)**, dhe analizën e porosive **Ollama (`qwen3:8b`)**.

> Aplikacioni është vetëm për bizneset (pa regjistrim publik dhe pa panel Super Admin).

## Veçoritë kryesore
- Hyrje me **Email & Fjalëkalim** (plus rivendosje fjalëkalimi).
- **Përmbledhje** me treguesit kryesorë (KPI) dhe trendin e porosive 7-ditore.
- **Mesazhet** (Facebook, Instagram, WhatsApp) me filtra kanali, kërkim të avancuar, detaje klienti dhe zbulim porosish me **Ollama (`qwen3:8b`)**.
- **Porositë** me filtra kanali/statusi, kërkim dhe përditësim statusi.
- **Njoftime Push (FCM / Expo)** për mesazhe dhe porosi të reja (plus hapje direkte e bisedës kur klikohet njoftimi dhe buton testi në skedën **Llogaria**).
- **Llogaria** me planin, limitet mujore, kanalet Meta, pajisjet push të regjistruara dhe ndërrimin e biznesit.

## Si ta nisni në telefon

Skedari `mobile/.env` është i plotësuar me konfigurimin e Firebase (`gen-lang-client-0534583532`).

```bash
cd mobile
npm install
npx expo start
```

Skanoni kodin QR me aplikacionin **Expo Go** në Android ose iOS.

## Njoftimet FCM në sfond (kur aplikacioni është i mbyllur)
- **Në Expo Go**: njoftimet funksionojnë direkt me **Expo Push Token** dhe njoftime lokale kur aplikacioni është hapur.
- **Për APK/IPA me FCM nativ (Firebase)**:
  1. Shkarkoni `google-services.json` (Android) dhe/ose `GoogleService-Info.plist` (iOS) nga Firebase Console për projektin `gen-lang-client-0534583532`.
  2. Vendosini në dosjen `mobile/` dhe lidhini në `app.json` (`android.googleServicesFile` / `ios.googleServicesFile`).
  3. Ndërtoni aplikacionin me `eas build --platform android` ose `eas build --platform ios`.
