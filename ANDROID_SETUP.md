# Gallery Android APK & Download Guide

এই প্রজেক্টটি **APK বিল্ড ও ডাউনলোডের জন্য সম্পূর্ণ প্রস্তুত** আছে। দুটি উপায়ে আপনি **Gallery APK** তৈরি করে ফোনে ইনস্টল করতে পারবেন:

---

## Option 1: GitHub থেকে সরাসরি APK ডাউনলোড (সবচেয়ে সহজ — Android Studio লাগবে না)

1. AI Studio চ্যাটের **GitHub** বাটনটি ক্লিক করে কোডটি আপনার GitHub রিপোজিটরিতে Push করুন।
2. GitHub-এ গিয়ে **Actions** ট্যাবে যান।
3. **`Build Gallery Android APK`** ওয়ার্কফ্লোটি শেষ হলে (প্রায় ৩–৫ মিনিট), নিচে **Artifacts → `Gallery-APK`** ক্লিক করে ZIP ডাউনলোড ও আনজিপ করলেই আসল **`app-debug.apk`** পেয়ে যাবেন।
4. APK টি আপনার Android ফোনে ইনস্টল করে পারমিশন দিন — ফোনের **সব ছবি, ভিডিও, Camera, WhatsApp, Downloads, Screenshots ও GIFs** অটোমেটিক লোড হয়ে যাবে।

*(এই অটো-বিল্ড ফাইলটি ইতিমধ্যেই `.github/workflows/build-apk.yml` হিসেবে যুক্ত করা আছে।)*

---

## Option 2: Android Studio দিয়ে নিজে বিল্ড করুন

```bash
npm install --legacy-peer-deps
npm install --no-save --legacy-peer-deps @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
```

তারপর নিচের ফাইলগুলো কপি করুন:
- `android-native/NativeGalleryPlugin.java` → `android/app/src/main/java/com/gallery/app/NativeGalleryPlugin.java`
- `android-native/MainActivity.java` → `android/app/src/main/java/com/gallery/app/MainActivity.java`
- `android-native/AndroidManifest.permissions.xml` এর লাইনগুলো → `android/app/src/main/AndroidManifest.xml` এর `<application>` ট্যাগের আগে বসান।

এরপর সিঙ্ক করে Android Studio-তে খুলুন:

```bash
npx cap sync android
npx cap open android
```

Android Studio-তে: **Build → Build Bundle(s) / APK(s) → Build APK(s)**।

---

## Admin Panel & Multi-Device Sync চেকলিস্ট

- **Admin Panel খোলার নিয়ম**: হোম স্ক্রিনের **HD Enhance** কার্ডের ঘূর্ণায়মান লাল বর্ডার লাইটটির চারপাশে আঙুল দিয়ে **একটানা ৩ বার ঘুরিয়ে টাচ** করুন।
- **স্থায়ী Admin Gmail**: `mdnirobi34@gmail.com` (**Continue with Google** দিয়ে ভেরিফায়েড লগইন)।
- **Firebase Rules**:
  - `firestore.rules` ইতিমধ্যেই ডিপ্লয় করা আছে (ডিভাইস রেজিস্ট্রি ও Admin সেটিংসের জন্য)।
  - অন্য ডিভাইস থেকে পুরো ছবি/ভিডিও প্রিভিউ দেখতে Firebase Console → **Storage** চালু করে `storage.rules` ফাইলের রুলসটি পাবলিশ করুন।
  - Web/Published URL থেকে Google Sign-In চালাতে Firebase Console → **Authentication → Settings → Authorized domains**-এ আপনার অ্যাপের ডোমেইন যুক্ত আছে কি না দেখে নিন।
- **AI Photo Enhancer**: সম্পূর্ণ ফোনের ভেতরেই (ESRGAN-RDN মডেল দিয়ে) কাজ করে।
