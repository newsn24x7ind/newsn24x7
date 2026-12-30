import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://aovbcfbqkdfwjnlfzpjo.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_7NhbhcDoFqKacXWWceR-QA_HHnk9KYx";

const BUCKET_NAME = "news-media";

const OWNER_UID = "7c6feccb-a8ae-41c3-929e-b57bf96a0941";

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);

const categories = [
    "national",
    "international",
    "politics",
    "sports",
    "entertainment",
    "technology"
];

const categoryContainers = {
    national: "nationalNews",
    international: "internationalNews",
    politics: "politicsNews",
    sports: "sportsNews",
    entertainment: "entertainmentNews",
    technology: "technologyNews"
};

const isAdminPage = window.location.pathname.endsWith("/admin.html");

/* Convert filename into a readable title */

function titleFromFileName(fileName) {
    const withoutExtension = fileName.replace(/\.[^/.]+$/, "");

    const titlePart = withoutExtension
        .replace(/^\d+_[a-zA-Z0-9-]+_/, "")
        .replace(/[-_]/g, " ");

    return titlePart.replace(/\b\w/g, letter => letter.toUpperCase());
}

/* Get public URL */

function getMediaUrl(path) {
    const { data } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(path);

    return data.publicUrl;
}

/* Get media from one category */

async function getCategoryMedia(category) {
    const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .list(category, {
            limit: 100,
            sortBy: {
                column: "created_at",
                order: "desc"
            }
        });

    if (error) {
        console.error("Error loading " + category, error);
        return [];
    }

    return (data || [])
        .filter(file => file.name && file.name !== ".emptyFolderPlaceholder")
        .map(file => {
            const path = category + "/" + file.name;

            return {
                name: file.name,
                path: path,
                category: category,
                title: titleFromFileName(file.name),
                url: getMediaUrl(path),
                createdAt: file.created_at || file.updated_at || ""
            };
        });
}

/* Get all media */

async function getAllMedia() {
    const results = await Promise.all(
        categories.map(category => getCategoryMedia(category))
    );

    return results
        .flat()
        .sort((a, b) => {
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });
}

/* Check image or video */

function isVideo(fileName) {
    return /\.(mp4|mov|quicktime)$/i.test(fileName);
}

/* Create media card */

function createMediaCard(item, showDelete = false) {
    const card = document.createElement("article");
    card.className = "media-card";

    let mediaElement;

    if (isVideo(item.name)) {
        mediaElement = document.createElement("video");
        mediaElement.src = item.url;
        mediaElement.controls = true;
        mediaElement.preload = "metadata";
    } else {
        mediaElement = document.createElement("img");
        mediaElement.src = item.url;
        mediaElement.alt = item.title;
        mediaElement.loading = "lazy";
    }

    const title = document.createElement("h3");
    title.textContent = item.title;

    const category = document.createElement("p");
    category.className = "category-name";
    category.textContent = item.category;

    card.appendChild(mediaElement);
    card.appendChild(title);
    card.appendChild(category);

    if (showDelete) {
        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-button";
        deleteButton.textContent = "Delete Media";

        deleteButton.addEventListener("click", async () => {
            const confirmed = confirm(
                "Are you sure you want to delete this media?"
            );

            if (!confirmed) return;

            deleteButton.disabled = true;
            deleteButton.textContent = "Deleting...";

            const { error } = await supabase.storage
                .from(BUCKET_NAME)
                .remove([item.path]);

            if (error) {
                alert("Delete failed: " + error.message);
                deleteButton.disabled = false;
                deleteButton.textContent = "Delete Media";
                return;
            }

            card.remove();
            alert("Media deleted successfully.");

            if (!isAdminPage) {
                await loadPublicMedia();
            }
        });

        card.appendChild(deleteButton);
    }

    return card;
}

/* Display public media */

async function loadPublicMedia() {
    const latestContainer = document.getElementById("latestNews");

    if (!latestContainer) return;

    latestContainer.innerHTML = "<p>Loading latest news...</p>";

    const allMedia = await getAllMedia();

    latestContainer.innerHTML = "";

    if (allMedia.length === 0) {
        latestContainer.innerHTML =
            '<p class="empty-message">No news uploaded yet. Please check again later.</p>';
    } else {
        allMedia.slice(0, 6).forEach(item => {
            latestContainer.appendChild(createMediaCard(item));
        });
    }

    for (const category of categories) {
        const container = document.getElementById(
            categoryContainers[category]
        );

        if (!container) continue;

        container.innerHTML = "";

        const categoryMedia = allMedia.filter(
            item => item.category === category
        );

        if (categoryMedia.length === 0) {
            container.innerHTML =
                '<p class="empty-message">No media available in this category.</p>';
            continue;
        }

        categoryMedia.slice(0, 6).forEach(item => {
            container.appendChild(createMediaCard(item));
        });
    }
}

/* Owner login */

async function handleLogin(event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const message = document.getElementById("loginMessage");

    message.textContent = "Logging in...";

    const { data, error } = await supabase.auth.signInWithPassword({
        email: email,
        password: password
    });

    if (error) {
        message.textContent = "Login failed: " + error.message;
        return;
    }

    if (data.user.id !== OWNER_UID) {
        await supabase.auth.signOut();
        message.textContent = "You are not authorized as the owner.";
        return;
    }

    message.textContent = "";
    await showAdminDashboard();
}

/* Show dashboard */

async function showAdminDashboard() {
    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user || user.id !== OWNER_UID) {
        document.getElementById("loginSection").hidden = false;
        document.getElementById("dashboardSection").hidden = true;
        return;
    }

    document.getElementById("loginSection").hidden = true;
    document.getElementById("dashboardSection").hidden = false;

    await loadAdminMedia();
}

/* Upload media */

async function handleUpload(event) {
    event.preventDefault();

    const title = document.getElementById("newsTitle").value.trim();
    const category = document.getElementById("newsCategory").value;
    const fileInput = document.getElementById("mediaFile");
    const file = fileInput.files[0];
    const message = document.getElementById("uploadMessage");
    const button = document.getElementById("uploadButton");

    if (!title || !category || !file) {
        message.textContent = "Please fill in all fields.";
        return;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "video/mp4",
        "video/quicktime"
    ];

    if (!allowedTypes.includes(file.type)) {
        message.textContent = "Please select a supported image or video.";
        return;
    }

    if (file.size > 50 * 1024 * 1024) {
        message.textContent = "File size must be 50 MB or less.";
        return;
    }

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user || user.id !== OWNER_UID) {
        message.textContent = "Owner login is required.";
        return;
    }

    const extension = file.name.split(".").pop().toLowerCase();

    const safeTitle = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    const uniqueFileName =
        Date.now() + "_" +
        crypto.randomUUID() + "_" +
        safeTitle + "." + extension;

    const filePath = category + "/" + uniqueFileName;

    button.disabled = true;
    button.textContent = "Uploading...";
    message.textContent = "Please wait while your media uploads.";

    const { error } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type
        });

    button.disabled = false;
    button.textContent = "Upload Media";

    if (error) {
        message.textContent = "Upload failed: " + error.message;
        return;
    }

    message.textContent = "Media uploaded successfully!";

    document.getElementById("uploadForm").reset();

    await loadAdminMedia();
}

/* Load owner gallery */

async function loadAdminMedia() {
    const gallery = document.getElementById("adminGallery");

    if (!gallery) return;

    gallery.innerHTML = "<p>Loading uploaded media...</p>";

    const allMedia = await getAllMedia();

    gallery.innerHTML = "";

    if (allMedia.length === 0) {
        gallery.innerHTML = "<p>No media uploaded yet.</p>";
        return;
    }

    allMedia.forEach(item => {
        gallery.appendChild(createMediaCard(item, true));
    });
}

/* Owner logout */

async function handleLogout() {
    await supabase.auth.signOut();

    document.getElementById("loginSection").hidden = false;
    document.getElementById("dashboardSection").hidden = true;

    document.getElementById("loginForm").reset();
    document.getElementById("loginMessage").textContent = "";
}

/* Start website */

if (isAdminPage) {
    document.getElementById("loginForm")
        ?.addEventListener("submit", handleLogin);

    document.getElementById("uploadForm")
        ?.addEventListener("submit", handleUpload);

    document.getElementById("logoutButton")
        ?.addEventListener("click", handleLogout);

    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (user && user.id === OWNER_UID) {
        await showAdminDashboard();
    } else {
        document.getElementById("loginSection").hidden = false;
        document.getElementById("dashboardSection").hidden = true;
    }

} else {
    await loadPublicMedia();
}
