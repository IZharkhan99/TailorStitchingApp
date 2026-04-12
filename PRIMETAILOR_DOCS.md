# PrimeTailor — Complete Project Documentation

> Premium SaaS business management platform for the Pakistani tailoring industry.  
> Built with React Native 0.83.1 | Supabase (PostgreSQL) | SQLite Offline-First

---

## Table of Contents
1. [Overview](#overview)
2. [User Roles & Access](#user-roles--access)
3. [Key Features](#key-features)
4. [Technical Stack](#technical-stack)
5. [Project Structure](#project-structure)
6. [Architecture](#architecture)
7. [Database Schema](#database-schema)
8. [Screen Flow & Navigation](#screen-flow--navigation)
9. [Offline-First Guarantee](#offline-first-guarantee)
10. [Data Access Layer](#data-access-layer)
11. [Sync Engine](#sync-engine)
12. [Authentication](#authentication)
13. [Payments (Safepay)](#payments-safepay)
14. [Subscription Plans](#subscription-plans)
15. [Localization (i18n)](#localization-i18n)
16. [Environment Setup](#environment-setup)
17. [Development Guidelines](#development-guidelines)
18. [Verification Checklist](#verification-checklist)

---

## Overview

PrimeTailor digitizes the traditional paper-based measurement books and order tracking for Pakistani tailoring shops, boutiques, and dressmakers. It provides a professional, localized experience with EasyPaisa/JazzCash payment support and multi-user roles.

---

## User Roles & Access

### 1. Tailor / Admin Interface
Designed for shop owners and employees to manage daily operations.
- **Customer Management**: Digital measurement profiles and order history
- **Order Workflow**: Status tracking (Pending → Processing → Ready → Delivered)
- **Inventory & Finances**: Fabric stock management and shop expense tracking
- **Templates**: Reusable measurement designs (Kurta, Shalwar Kameez, etc.)
- **Payments**: Billing via Safepay (EasyPaisa/JazzCash)
- **Chat**: Direct messaging with customers (Pro plan only)

### 2. Customer Interface
A dedicated client-side portal for order transparency.
- **Real-time Tracking**: Direct visibility into stitching progress
- **Measurement Profile**: View personal measurements and styles
- **Professional Chat**: WhatsApp-style communication with tailor
- **Order History**: Archives of all previously stitched items

---

## Key Features

### Order & Measurement System
- Visual Measurements: Specialized UI for recording dimensions with illustrative icons
- Design-only Ordering: Customers can place orders for existing measurements but change the design/fabric
- Templates: Quick-start measurement schemas for different garment types

### Operations & Financials
- Fabric Inventory: Log available cloth types, colors, and stock levels
- Shop Expenses: Built-in ledger for rent, utilities, and raw materials
- Digital Invoices: Generate professional invoices with automated WhatsApp sharing

### Communication
- In-App Chat: Real-time messaging (Supabase Realtime) for design clarifications
- In-App Notifications: Order status updates, new messages alerts
- Multi-Language & Theme: Dark/Light mode + English/Urdu localization

---

## Technical Stack

| Component         | Technology                                |
|-------------------|-------------------------------------------|
| App Core          | React Native (v0.83.1)                    |
| Primary Database  | Supabase (PostgreSQL)                     |
| Local Cache       | SQLite (react-native-sqlite-storage)      |
| Storage           | Supabase Storage (Images & Files)         |
| Notifications     | In-App (Supabase Realtime)                |
| Payments          | Safepay (EasyPaisa/JazzCash)              |
| State Management  | React Context API                         |
| Navigation        | React Navigation (Stack + Bottom Tabs)    |
| Localization      | Custom i18n (English + Urdu)              |
| Auth              | Simulated OTP (Supabase profiles table)   |

---

## Project Structure

```
TailorStitchingApp/
├── App.tsx                          # App entry — wraps providers
├── index.js                         # RN entry point
├── .env                             # Environment variables
├── package.json                     # Dependencies
│
├── src/
│   ├── screens/                     # 22 UI Screens
│   │   ├── Login.js                 # Phone-based auth
│   │   ├── OtpVerification.js       # Simulated OTP
│   │   ├── ForgotPassword.js        # Password reset
│   │   ├── AdminDashboard.js        # Tailor metrics hub
│   │   ├── PendingOrder.js          # Active order tracking
│   │   ├── AddOrder.js              # Multi-step order form
│   │   ├── CompleteOrder.js         # Finished orders + invoices
│   │   ├── Customer.js              # Customer management
│   │   ├── Profile.js               # Tailor profile settings
│   │   ├── EditProfile.js           # Profile editing
│   │   ├── CreateTemplates.js       # Measurement templates
│   │   ├── FabricInventory.js       # Fabric stock management
│   │   ├── ShopExpenses.js          # Expense ledger
│   │   ├── Notification.js          # Tailor notifications
│   │   ├── ChatScreen.js            # Real-time messaging
│   │   ├── ChatListScreen.js        # Chat directory
│   │   ├── ReportProblem.js         # Bug reporting
│   │   ├── CustomerDashboard.js     # Customer order tracker
│   │   ├── CustomerProfile.js       # Customer profile
│   │   ├── CustomerHistory.js       # Past orders
│   │   ├── CustomerNotification.js  # Customer alerts
│   │   └── Tailors.js               # Browse tailors directory
│   │
│   ├── Components/                  # Shared utilities
│   │   ├── AppIcons.js              # Centralized icon registry
│   │   ├── AppInitializer.js        # Splash screen logic
│   │   ├── ImageViewerModal.js      # Image preview modal
│   │   ├── SendPushNotification.js  # Notification helper
│   │   ├── formateDateTime.js       # Date/time formatting
│   │   ├── getUserSession.js        # AsyncStorage session reader
│   │   ├── normalizePhone.js        # Phone number normalization
│   │   ├── saveUserSession.js       # Session persistence
│   │   └── useLocation.js           # Location context hook
│   │
│   ├── Navigation/                  # Navigation stacks
│   │   ├── Navigation.js            # Root navigator (role-based)
│   │   ├── AuthStack.js             # Login → OTP → ForgotPw
│   │   ├── TailorNavigator.js       # Tailor stack screens
│   │   ├── CustomerNavigator.js     # Customer stack screens
│   │   ├── TabNavigator.js          # Tailor bottom tabs
│   │   ├── CustomerTabNavigator.js  # Customer bottom tabs
│   │   └── RootNavigation.js        # Navigation ref for outside usage
│   │
│   ├── ContextAPI/                  # Global state providers
│   │   ├── AuthProvider.js          # Auth state + sync init
│   │   ├── ThemeProvider.js         # Dark/Light mode + colors
│   │   ├── LanguageProvider.js      # EN/UR toggle + t() helper
│   │   └── LocationProvider.js      # GPS tracking + Supabase sync
│   │
│   ├── Services/                    # Business logic layer
│   │   ├── dataService.js           # THE unified data access layer
│   │   ├── syncService.js           # SQLite ↔ Supabase sync engine
│   │   ├── authService.js           # Login/register/password
│   │   ├── paymentService.js        # Safepay configuration
│   │   ├── featureGate.js           # Free/Pro plan checks
│   │   └── InvoiceService.js        # Invoice generation & sharing
│   │
│   ├── Database/
│   │   └── database.js              # SQLite schema + CRUD helpers
│   │
│   ├── Supabase/
│   │   ├── supabaseClient.js        # Supabase client init
│   │   └── uploadImageToSupabase.js  # Image upload helper
│   │
│   ├── Utils/
│   │   └── featureGate.js           # (Legacy duplicate — unused)
│   │
│   ├── i18n/
│   │   └── translations.js          # English + Urdu strings (150+ keys)
│   │
│   └── Resource/                    # 75 PNG/JPG images (icons, UI assets)
│
├── android/                         # Android native project
├── ios/                             # iOS native project
└── __tests__/                       # Jest test file
```

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                     React Native v0.83.1                          │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌─────────────┐   │
│  │ 22 Screens │ │ 4 Context  │ │ Navigation │ │ Components  │   │
│  └─────┬──────┘ └──────┬─────┘ └─────┬──────┘ └──────┬──────┘   │
│        │               │              │               │           │
│  ┌─────┴───────────────┴──────────────┴───────────────┴───────┐  │
│  │              DATA ACCESS LAYER (dataService.js)             │  │
│  │      Screens ONLY call this. Never touch DB directly.       │  │
│  └────────────────┬────────────────────────┬──────────────────┘  │
│                   │                        │                      │
│  ┌────────────────┴───────┐  ┌─────────────┴───────────────┐    │
│  │   SQLite (LOCAL)        │  │   Supabase (CLOUD)           │    │
│  │   PrimeTailor.db        │  │   PostgreSQL (13 tables)     │    │
│  │   - Orders              │  │   - Auth (simulated OTP)     │    │
│  │   - Customers           │  │   - Realtime (Chat)          │    │
│  │   - Designs             │  │   - Storage (Images)         │    │
│  │   - Fabrics             │  │   - RLS (Row Level Security) │    │
│  │   - Expenses            │  │                              │    │
│  │   - Cost List           │  │                              │    │
│  │   - Templates           │  │                              │    │
│  │   - Notifications       │  │                              │    │
│  │   - Reports             │  │                              │    │
│  └────────────────┬───────┘  └─────────────┬───────────────┘    │
│                   │                        │                      │
│  ┌────────────────┴────────────────────────┴────────────────┐   │
│  │          SYNC ENGINE (syncService.js)                      │   │
│  │   NetInfo listener → push unsynced → pull latest           │   │
│  │   Strategy: Last-Write-Wins (Local → Cloud)                │   │
│  └──────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
```

### Key Principles
1. **Offline-First**: All reads/writes go through SQLite first
2. **Data Access Layer**: Screens NEVER touch SQLite or Supabase directly — all go through `dataService.js`
3. **Syncing**: NetInfo listener in `syncService.js` handles pushing unsynced rows when connectivity is restored
4. **Localization**: All user-visible strings go through `useLanguage().t('key')`. Layout stays LTR even in Urdu mode
5. **Feature Gating**: Actions like adding customers or chat check subscription plan via `featureGate.js`
6. **Invoice Flow**: Invoice generation only happens on `CompleteOrder` screen after an order reaches `finished` state

---

## Database Schema

### Supabase — 13 Tables

**1. profiles**
```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  address TEXT DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('Tailor', 'Customer')),
  password TEXT NOT NULL,
  image_url TEXT DEFAULT '',
  location JSONB DEFAULT '{"latitude": 0, "longitude": 0}',
  theme_preference TEXT DEFAULT 'light',
  language_preference TEXT DEFAULT 'en',
  push_token TEXT,
  online BOOLEAN DEFAULT false,
  profile_picture BOOLEAN DEFAULT false,
  cost_list_setup BOOLEAN DEFAULT false,
  garments_feature BOOLEAN DEFAULT false,
  measurement_feature BOOLEAN DEFAULT false,
  ratings JSONB DEFAULT '[]',
  avg_rate NUMERIC(3,2) DEFAULT 0,
  total_stars INTEGER DEFAULT 0,
  rating_count INTEGER DEFAULT 0,
  subscription_plan TEXT DEFAULT 'free' CHECK (subscription_plan IN ('free', 'pro')),
  subscription_status TEXT DEFAULT 'trial' CHECK (subscription_status IN ('trial', 'active', 'expired')),
  trial_start_date TIMESTAMPTZ DEFAULT now(),
  trial_end_date TIMESTAMPTZ DEFAULT (now() + INTERVAL '60 days'),
  subscription_expiry TIMESTAMPTZ,
  last_payment_id UUID,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

**2. customers**
```sql
CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tailor_phone TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_image TEXT DEFAULT '',
  address TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(tailor_phone, customer_phone)
);
```

**3. customer_designs**
```sql
CREATE TABLE customer_designs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
  tailor_phone TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  design_name TEXT NOT NULL,
  measurements JSONB DEFAULT '[]',
  garment_features JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

**4. orders**
```sql
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tailor_phone TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_image TEXT DEFAULT '', customer_address TEXT DEFAULT '',
  cloth_type TEXT DEFAULT '', cloth_color TEXT DEFAULT '',
  design_type TEXT DEFAULT '',
  measurements JSONB DEFAULT '[]',
  garment_features JSONB DEFAULT '[]',
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','inprocess','complete','finished')),
  order_type_top TEXT DEFAULT 'Normal', order_type_bottom TEXT DEFAULT '',
  amount NUMERIC(10,2) DEFAULT 0, paid_advance NUMERIC(10,2) DEFAULT 0,
  amount_status TEXT DEFAULT 'Unpaid' CHECK (amount_status IN ('Paid','Unpaid','Partial')),
  order_date TEXT DEFAULT '', delivery_date TEXT DEFAULT '', complete_date TEXT DEFAULT '',
  is_urgent BOOLEAN DEFAULT false, received_by TEXT DEFAULT '',
  discount_applied NUMERIC(10,2) DEFAULT 0, additional_instructions TEXT DEFAULT '',
  is_rated BOOLEAN DEFAULT false, rating NUMERIC(2,1) DEFAULT 0, rating_feedback TEXT DEFAULT '',
  fabric_id TEXT, fabric_details JSONB DEFAULT '{}',
  fabric_calculation TEXT DEFAULT '', fabric_cost NUMERIC(10,2) DEFAULT 0,
  images JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now()
);
```

**5. cost_list** — Tailor pricing per garment type  
**6. fabrics** — Fabric inventory with brand, color, price, quantity  
**7. shop_expenses** — Expense tracking (type, amount, date)  
**8. templates** — Reusable measurement schemas (JSONB)  
**9. notifications** — In-app notification system  
**10. chats** — Chat conversations (users array, last message)  
**11. messages** — Individual messages (sender, receiver, text, seen)  
**12. transactions** — Safepay payment records  
**13. reports** — Bug/problem reports  

### SQLite Mirror
SQLite tables mirror Supabase with two extra columns:
- `synced INTEGER DEFAULT 0` — 0 = needs push to cloud, 1 = synced
- `deleted INTEGER DEFAULT 0` — Soft delete for sync

JSONB fields are stored as TEXT strings. `dataService.js` handles `JSON.parse()`/`JSON.stringify()` transparently.

---

## Screen Flow & Navigation

```
App.tsx
└── AuthProvider → ThemeProvider → LanguageProvider → AppInitializer → LocationProvider
    └── Navigation.js (role-based routing)
        ├── No User → AuthStack
        │   ├── Login.js
        │   ├── OtpVerification.js
        │   └── ForgotPassword.js
        │
        ├── Role: Tailor → TailorNavigator
        │   └── TabNavigator (Bottom Tabs)
        │       ├── Dashboard (AdminDashboard.js)
        │       ├── Pending (PendingOrder.js)
        │       ├── Add Order (AddOrder.js)
        │       ├── Complete (CompleteOrder.js)
        │       └── Profile (Profile.js)
        │   └── Stack Screens:
        │       ├── Customer.js, EditProfile.js
        │       ├── CreateTemplates.js, FabricInventory.js
        │       ├── ShopExpenses.js, ChatScreen.js
        │       ├── ChatListScreen.js, ReportProblem.js
        │       └── Notification.js
        │
        └── Role: Customer → CustomerNavigator
            └── CustomerTabNavigator (Bottom Tabs)
                ├── Home (CustomerDashboard.js)
                ├── Tailors (Tailors.js)
                ├── Activity (CustomerNotification.js)
                └── Profile (CustomerProfile.js)
            └── Stack Screens:
                ├── CustomerHistory.js, ChatScreen.js
                └── ReportProblem.js
```

### AddOrder.js Multi-Step Flow
1. **Step 1**: Customer Info (dynamic search/selection)
2. **Step 2**: Measurements (visual icon-based inputs)
3. **Step 3**: Fabric & Delivery (urgent flags, pick-up dates)

### Order Status Flow
`pending` → `inprocess` → `complete` → `finished`

---

## Offline-First Guarantee

### Read Flow
```
User opens screen
  → SQLite loads instantly (0ms latency)
  → Screen renders with local data
  → Background: Check NetInfo
     ├─ ONLINE: Pull latest from Supabase → update SQLite
     └─ OFFLINE: Do nothing (app works fine)
```

### Write Flow
```
User creates/edits data
  → ALWAYS saves to SQLite first (instant, guaranteed, synced=0)
  → Try Supabase immediately:
     ├─ SUCCESS: Set synced=1 in SQLite
     └─ FAIL/OFFLINE: Leave synced=0 (will sync later)
  → NetInfo listener triggers on reconnect → auto-push synced=0 rows
```

### Guarantees
- ✅ Data never lost — always saved to SQLite before network call
- ✅ App loads instantly — no waiting for network
- ✅ Works in airplane mode — full CRUD on local data
- ✅ Auto-syncs when connection restored
- ✅ Conflict resolution: Last-write-wins (local → cloud)

### Requires Internet
- ⚠️ First-time login/registration
- ⚠️ Chat (Supabase Realtime)
- ⚠️ Image uploads
- ⚠️ Payments (Safepay)
- ⚠️ Customer Dashboard (cross-tailor queries)
- ⚠️ Tailors Directory

---

## Data Access Layer

`src/Services/dataService.js` — THE only API screens should call. Abstracts SQLite + Supabase.

### API Summary

| Domain | Functions |
|--------|-----------|
| **Orders** | `getOrders()`, `getOrdersForCustomer()`, `createOrder()`, `updateOrder()`, `deleteOrder()` |
| **Customers** | `getCustomers()`, `createCustomer()`, `updateCustomer()`, `deleteCustomer()`, `getCustomerCount()` |
| **Designs** | `getDesigns()`, `saveDesign()`, `deleteDesign()` |
| **Fabrics** | `getFabrics()`, `createFabric()`, `updateFabric()`, `deleteFabric()` |
| **Expenses** | `getExpenses()`, `createExpense()`, `updateExpense()`, `deleteExpense()` |
| **Cost List** | `getCostList()`, `saveCostItem()`, `deleteCostItem()` |
| **Templates** | `getTemplates()`, `saveTemplate()`, `deleteTemplate()` |
| **Notifications** | `getNotifications()`, `createNotification()`, `markNotificationRead()`, `deleteNotification()`, `getUnreadCount()` |
| **Reports** | `getReports()`, `createReport()`, `updateReport()`, `deleteReport()` |
| **Profiles** | `getProfile()`, `updateProfile()`, `getAllTailors()`, `getTailorFabrics()` — always via Supabase (no SQLite) |

---

## Sync Engine

`src/Services/syncService.js`

| Function | Purpose |
|----------|---------|
| `syncToCloud(phone)` | Push all `synced=0` rows to Supabase |
| `syncFromCloud(phone)` | Pull latest from Supabase into SQLite |
| `fullSync(phone)` | Both directions |
| `startSyncListener(phone)` | NetInfo auto-sync on reconnect |

---

## Authentication

`src/Services/authService.js` — Uses Supabase `profiles` table (no Firebase Auth).

| Function | Purpose |
|----------|---------|
| `checkUserExists(phone)` | Look up phone in profiles table |
| `registerUser(data)` | Create new profile |
| `loginUser(phone, pw)` | Verify password |
| `updatePassword(phone, pw)` | Change password |

**Login Flow**: Phone → Check exists → Password → Set session in AsyncStorage + AuthProvider  
**Register Flow**: Form → OTP screen → Simulated OTP → Insert profile → Session  
**OTP**: Simulated (free tier). Can upgrade to Supabase Pro for real SMS OTP.

---

## Payments (Safepay)

`src/Services/paymentService.js` — Sandbox mode.

**Config**: 
- Client Key stored in `.env` as `SAFEPAY_CLIENT_KEY`
- Environment: `sandbox` (switch to `production` for live)
- Currency: PKR (Pakistani Rupee)
- Supports: EasyPaisa, JazzCash

**Payment Types**:
1. **Order deposits** — Customer pays advance during order creation
2. **Balance payments** — Remaining payment on order completion
3. **Subscription** — Monthly Pro plan payment (500 PKR/month)

---

## Subscription Plans

| Feature               | Free      | Pro (500 PKR/mo) |
|-----------------------|-----------|-------------------|
| Max Customers         | 10        | Unlimited         |
| Chat                  | ❌ No     | ✅ Yes            |
| Orders                | Unlimited | Unlimited         |
| Fabric Inventory      | ✅        | ✅                |
| Expenses              | ✅        | ✅                |
| Templates             | ✅        | ✅                |
| Invoices              | ✅        | ✅                |
| Notifications         | ✅        | ✅                |

Trial: 60 days free after registration.

---

## Localization (i18n)

`src/i18n/translations.js` — 150+ string keys in English + Urdu.

**Usage**:
```javascript
import { useLanguage } from '../ContextAPI/LanguageProvider';
const { t, isUrdu, toggleLanguage } = useLanguage();

// In JSX:
<Text>{t('dashboard')}</Text>  // "Dashboard" or "ڈیش بورڈ"
```

**Categories**: Navigation, Dashboard, Orders, Status, Auth, Common, Chat, Customer, Subscription, Fabric, Profile, Invoices, Expenses, Notifications, Reports

**Note**: Layout remains LTR even in Urdu mode — only strings are translated.

---

## Environment Setup

### .env file (project root)
```
SUPABASE_URL=<your-supabase-url>
SUPABASE_ANON_KEY=<your-anon-key>
SAFEPAY_CLIENT_KEY=<your-safepay-key>
SAFEPAY_ENVIRONMENT=sandbox
```

### First-time setup
```bash
npm install
cd ios && pod install && cd ..
npx react-native run-android   # Android
npx react-native run-ios       # iOS
```

---

## Development Guidelines

### When Modifying a Screen
1. Import hooks: `const { colors, isDark } = useTheme();` and `const { t } = useLanguage();`
2. Use `colors.*` from ThemeProvider — never hardcode color values
3. Replace hardcoded strings with `t('key')` from translations
4. Use `dataService.*` for all data operations — never import Supabase or SQLite directly
5. Check feature gates before restricted actions (`canAddCustomer`, `canUseChat`)

### Data Pattern
```javascript
// READ
const result = await dataService.getOrders(phone);
// result = { data: [...], source: 'local'|'server'|'offline' }

// WRITE
const result = await dataService.createOrder(orderData);
// result = { id, success: true }
```

---

## Verification Checklist

### Foundation
- [ ] All 13 tables visible in Supabase dashboard
- [ ] Indexes & RLS policies applied
- [ ] Realtime enabled for messages, chats, notifications
- [ ] .env values load correctly
- [ ] SQLite database opens successfully

### Per Screen
- [ ] Screen loads data from SQLite
- [ ] Airplane mode → data still loads
- [ ] Go online → data syncs to Supabase
- [ ] CRUD operations work
- [ ] Dark mode renders correctly
- [ ] Urdu translations display correctly

### Chat
- [ ] Real-time messaging works between two devices
- [ ] Free plan users see upgrade prompt instead of chat

### Payments
- [ ] Sandbox payment completes
- [ ] Transaction recorded in Supabase
- [ ] Plan upgrades from Free to Pro
- [ ] Customer limit removed & chat unlocked after upgrade

### Final Acceptance
- [ ] Complete order lifecycle: Pending → InProcess → Complete → Finished
- [ ] Invoice generated and shared via WhatsApp
- [ ] App works fully offline (airplane mode test)
- [ ] App syncs when coming back online
- [ ] Both English and Urdu work everywhere
- [ ] Dark and Light mode work everywhere
- [ ] Free plan: 10 customer limit enforced, no chat
- [ ] Pro plan: unlimited customers, chat enabled
