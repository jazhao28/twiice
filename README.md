# ClosetLens

**AI-powered mobile app helping users reduce clothing overconsumption through visual similarity detection.**

ClosetLens is a full-stack mobile application that allows users to digitize their wardrobe and compare new clothing items against what they already own. Using multimodal CLIP embeddings and Approximate Nearest Neighbor (ANN) search, the app detects visually and semantically similar items in real time — helping users avoid redundant purchases.

Designed in Figma and built from scratch by a cross-functional engineering team.

---

## 🚀 What the App Does

* Sign in with Apple or Google
* Upload clothing items to a personal digital closet
* Add category or text descriptions
* Generate image + text embeddings using CLIP
* Perform fast similarity search with FAISS ANN
* Store images securely in AWS S3
* Edit and delete items safely
* Fully functional mobile experience (React Native + Expo)

The result: a user can photograph a potential purchase and instantly see whether they already own something similar.

---

## 🎨 Design & UX

ClosetLens was designed in **Figma** with a cohesive mobile-first design system, including:

* Consistent typography and spacing scale
* Component-based design system
* Defined interaction states (loading, error, empty)
* Clear similarity explanation UI
* Structured design-to-development handoff

The UI was iteratively refined to balance clarity, speed, and minimal cognitive load.

---

## 🧠 Technical Highlights

### Full-Stack Architecture

* **Frontend:** React Native (Expo), TypeScript
* **Backend:** Flask API with layered service architecture
* **Storage:** AWS S3 + database-backed metadata
* **Search:** FAISS ANN index with per-user isolation
* **Auth:** Apple + Google OAuth integration

### ML Integration

* Multimodal CLIP embeddings (image + text)
* Cosine similarity scoring
* Per-user ANN indexing
* Real-time embedding generation + retrieval

### Engineering Practices

* Branch protections + structured PR workflow
* Modular backend design (routes → services → embeddings → ANN)
* Integration tests
* Auth-scoped endpoints
* Production-style error handling

---

## 🏗 Architecture Overview

```
Mobile App (React Native)
        ↓
Flask API (Auth + Routes)
        ↓
Embedding Layer (CLIP)
        ↓
ANN Index (FAISS)
        ↓
AWS S3 + Database
```

All operations are isolated per authenticated user.

---

## 📈 Current Status

* Fully functional end-to-end pipeline
* Real authentication
* Cloud storage integration
* Multimodal similarity search
* Mobile-ready build via Expo

Actively refining performance, UX polish, and scalability ahead of final release (Spring 2026).

---

## 👥 Team

* Gabriel Venezia – Frontend
* Jason Zhao – ANN / Search
* Wing Lai – Backend / Infrastructure
* Shreyans Porwal – Embeddings
* Siddharth Sai – Backend Integration
* Kaitlyn Chang – UI/UX Design
* Keren Skariah – Engineering Manager

---

## 🌱 Why This Matters

Fast fashion often relies on impulse and forgetfulness. ClosetLens introduces awareness into the purchasing process using applied computer vision and scalable backend engineering.

This project demonstrates:

* Applied ML integration in production systems
* Real-world authentication + cloud infrastructure
* Mobile-first UX implementation
* Design-to-development collaboration using Figma
* Collaborative full-stack engineering