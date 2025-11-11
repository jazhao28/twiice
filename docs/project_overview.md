# Overconsumption App — Project Overview

## Project Summary

The **Overconsumption App** helps users make mindful clothing purchases by leveraging **computer vision** to identify similar items they already own.
Users can **scan their closet** and then **take a photo of a new item while shopping** — the app analyzes both images to determine whether the new piece is visually similar to existing clothing.
The goal is to **combat consumerism**, promote **sustainable shopping habits**, and empower users to make intentional wardrobe decisions.

---

## Project Objectives

* Develop a **mobile/web app** that allows users to upload and scan clothing images.
* Use **image embedding and similarity models** to compare new items with the user’s existing wardrobe.
* Provide a simple and intuitive **frontend interface** with clear visual feedback.
* Establish a scalable **backend system** capable of handling image uploads, storage, and model inference.
* Promote sustainability by reducing duplicate purchases and unnecessary spending.

---

## Core Components

### 1. **Frontend (UI)**

* Framework: **React** (potentially with Next.js or React Native for mobile)
* Key features:

  * Upload interface for closet images
  * Camera input or upload for new items
  * Display of similarity results (e.g., “You already have something like this!”)
  * Clean, minimal, and intuitive design

### 2. **Backend (API)**

* Framework: **Flask** 
* Responsibilities:

  * Handle image uploads
  * Manage user and closet data
  * Communicate with the computer vision model
  * Return similarity results to the frontend

### 3. **Computer Vision Model**

* Core technology:

  * **Image embedding model** (e.g., CLIP, ResNet, or EfficientNet)
  * **Cosine similarity** to measure visual similarity
* Functionality:

  * Extract embeddings from user’s clothing images
  * Compare embeddings between closet items and new uploads
  * Return a similarity score or recommendation

---

## Data

* Training/testing data may come from:

  * Public fashion datasets (e.g., DeepFashion, Fashion-MNIST)
  * User-uploaded closet images (for real-world testing)
* Additional preprocessing scripts will handle:

  * Image resizing and normalization
  * Feature extraction and embedding storage


---

## Tech Stack

| Component           | Tool                                    |
| ------------------- | --------------------------------------- |
| **Frontend**        | React, Tailwind CSS                     |
| **Backend**         | Flask / FastAPI                         |
| **Database**        | SQLite or PostgreSQL                    |
| **Model**           | CLIP, TensorFlow / PyTorch              |
| **Version Control** | GitHub                                  |
| **Deployment**      | Render / AWS / Firebase (to be decided) |

---

## Deliverables

* Fully functional app where users can:

  1. Upload closet images
  2. Upload or take a new photo
  3. Receive visual similarity results
* Clean documentation and demo-ready interface by **May 2025**.