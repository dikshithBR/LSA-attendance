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

## Hosting on GitHub Pages (Public Repository)

This repository is pre-configured with relative Vite asset paths (`base: './'`) and a GitHub Actions deployment workflow (`.github/workflows/deploy.yml`).

1. **Push to GitHub**: Push the code to the `main` branch of your public GitHub repository.
2. **Enable GitHub Pages**: Open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**. GitHub will automatically build and publish the site at `https://<your-username>.github.io/<repo-name>/`.
3. **Authorize Your Domain in Firebase**: Open **Firebase Console → `lsa-attendance` → Authentication → Settings → Authorized domains → Add domain** and add `<your-username>.github.io` so Google Sign-In works on GitHub Pages.

> **Security Note**: `firebase-applet-config.json` contains only public Firebase web app identifiers (safe to commit in a public repository). All data protection is enforced server-side by `firestore.rules` and Firebase Authentication's Authorized Domains.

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
