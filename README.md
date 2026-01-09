# ClosetLens

**An AI-powered tool to help people shop more intentionally and reduce overconsumption.**

ClosetLens is a mobile-friendly web application that lets users **scan their closet**, upload photos of clothing items, and—when they’re shopping—**compare a new item to what they already own**. Using image embeddings and approximate nearest neighbor (ANN) search, the app identifies items that look visually similar so users can avoid buying duplicates (or overly similar pieces).

Our mission is to make sustainable shopping effortless by giving people real visibility into their closets.

## What ClosetLens Does

* **Upload clothing photos** into your digital closet
* **Automatically generate embeddings** for each item using a pretrained vision model
* **Compare new photos** to your existing wardrobe in real time
* **Identify visual duplicates** using ANN similarity search
* **Organize and store items securely with AWS S3**

No more guessing whether you already own something similar—your closet becomes searchable, comparable, and smart.

## Tech Stack

### **Frontend**

* React + Vite
* TailwindCSS
* Upload interface + Closet preview UI

### **Backend**

* Flask API
* Routes for upload, compare, and file management
* AWS S3 integration
* Embedding generation + ANN search

### **Models**

* Pretrained image-embedding model (e.g., CLIP / ViT)
* ANN index (Faiss / Annoy / ScaNN) for similarity search

## Current Project Structure (Early Stage)

* Frontend + backend are connected
* Flask routes for upload, compare, and file listing
* Initial React screens for upload + closet view
* Pretrained model tests completed
* Early S3 + ANN design underway

## Roadmap (Short-Term)

**Next:**

* Finalize S3 structure and upload pipeline
* Generate embeddings for uploaded items
* Build first functional ANN prototype
* Build simple “you already own something similar” comparison UI

## Team

A cross-disciplinary team students including:

* Gabriel Venezia
* Jason Zhao
* Keren Skariah (EM)
* Shreyans Porwal
* Siddharth Sai
* Wing Lai

Working together to build a real, production-ready AI product by May 2026.

## Our Why

Most people can’t remember everything in their closet—and brands rely on that. ClosetLens aims to empower consumers, reduce unnecessary purchases, and make sustainability practical, not preachy.
