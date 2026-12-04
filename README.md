# LSA Attendance

Attendance, batch, student, and fee management portal for **LSA Badminton Academy**, built with React, Vite, Tailwind CSS, Firebase Authentication (Google Sign-In), and Cloud Firestore (`lsa-attendance`).

## Features

- **Role-Based Access (`Admin` & `Coach`)**:
  - Google Sign-In (`prompt: select_account`) automatically registers each user in Firestore on first login.
  - Primary Admin (`dikshithbr1354@gmail.com`) assigns **Admin**, **Coach**, or **Member** roles atomically.
  - **Admins** access Overview, Batches, Students, Attendance, and Fee Management.
  - **Coaches** access the same operational tools except **Fee Management**, which is hidden in the UI and blocked in `firestore.rules`.
- **Kids, Adults & Elite Batch Management**: Create, edit, schedule, and archive training batches across all three program categories.
- **Student Roster & Enrollment**: Enroll students into batches with guardian details, contact phones, join dates, and category filters.
- **Daily Attendance, History & CSV Export**: Record **Present**, **Absent**, and **Make-up Session** statuses per batch/date, review filterable history, and export CSV reports.
- **Bifurcated Fee Management (Admin Only)**: Configure monthly rates for Kids, Adults, and Elite, inspect bifurcated monthly collection summaries, track Paid/Pending payments with payment method details, and copy one-click WhatsApp fee reminder messages.

## Local Development

```bash
npm install
npm run dev
```

## Build & Validation

```bash
npm run lint
npx eslint firestore.rules
npm run build
```

## Deploying to Public Hosting

1. Push this repository to GitHub (`.env*` files are ignored via `.gitignore`; `firebase-applet-config.json` contains only public Firebase web client identifiers).
2. Deploy `dist/` to Firebase Hosting, Vercel, Netlify, or GitHub Pages.
3. Add your hosted domain under **Firebase Console → Authentication → Settings → Authorized domains** in `lsa-attendance`.
4. Review and deploy `firestore.rules` whenever updating Firestore rules (`firebase deploy --only firestore:rules`).
