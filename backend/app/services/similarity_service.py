from .storage_service import list_uploaded

def compute_similarity(filename1: str, filename2: str) -> float:
    """
    Compute similarity between uploaded clothing images. This is just a placeholder for testing.
    """

    uploaded_files = list_uploaded()
    if not uploaded_files:
        return 0.0

    # Placeholder for actual similarity computation logic
    return 0.85
