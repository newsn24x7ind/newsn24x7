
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

const isAdminPage = window.location.pathname.endsWith("admin.html");

function showMessage(id, message, success = false) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "green" : "red";
}

function titleFromFileName(fileName) {
    const name = fileName.replace(/\.[^/.]+$/, "");
    const title = name.replace(/^\d+_[a-zA-Z0-9-]+_/, "");

    return title.replace(/[-_]/g, " ")
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function getMediaUrl(path) {
    return supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(path).data.publicUrl;
}

function isVideo(fileName) {
    return /\.(mp4|mov)$/i.test(fileName);
}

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
        console.error(error);
        return [];
    }

    return (data || [])
        .filter(file =>
            file.name &&
            file.name !== ".emptyFolderPlaceholder"
        )
        .map(file => {
            const path = category + "/" + file.name;

            return {
                name: file.name,
                path,
                category,
                title: titleFromFileName(file.name),
                url: getMediaUrl(path),
                createdAt: file.created_at || file.updated_at || ""
            };
        });
}

async function getAllMedia() {
    const results = await Promise.all(
        categories.map(getCategoryMedia)
    );

    return results.flat().sort((a, b) =>
        new Date(b.createdAt || 0) -
        new Date(a.createdAt || 0)
    );
}

function createMediaCard(item, showDelete = false) {
    const card = document.createElement("article");
    card.className = "media-card";

    let media;

    if (isVideo(item.name)) {
        media = document.createElement("video");
        media.controls = true;
        media.preload = "metadata";
    } else {
        media = document.createElement("img");
        media.alt = item.title;
        media.loading = "lazy";
    }

    media.src = item.url;

    const heading = document.createElement("h3");
    heading.textContent = item.title;

    const category = document.createElement("p");
    category.className = "category-name";
    category.textContent = item.category;

    card.append(media, heading, category);

    if (showDelete) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-button";
        deleteButton.textContent = "Delete Media";

        deleteButton.addEventListener("click", async () => {
            if (!confirm("Are you sure you want to delete this media?")) {
                return;
            }

            deleteButton.disabled = true;

            const { error } = await supabase.storage
                .from(BUCKET_NAME)
                .remove([item.path]);

            if (error) {
                alert("Delete failed: " + error.message);
                deleteButton.disabled = false;
                return;
            }

            await loadAdminMedia();
        });

        card.appendChild(deleteButton);
    }

    return card;
}

async function loadPublicMedia() {
    const latest = document.getElementById("latestNews");

    if (!latest) return;

    latest.textContent = "Loading latest news...";

    const allMedia = await getAllMedia();

    latest.innerHTML = "";

    if (allMedia.length === 0) {
        latest.textContent = "No news uploaded yet.";
    }

    allMedia.slice(0, 6).forEach(item => {
        latest.appendChild(createMediaCard(item));
    });

    for (const category of categories) {
        const container = document.getElementById(
            categoryContainers[category]
        );

        if (!container) continue;

        container.innerHTML = "";

        const filtered = allMedia.filter(
            item => item.category === category
        );

        if (filtered.length === 0) {
            container.textContent =
                "No media available in this category.";
        }

        filtered.slice(0, 6).forEach(item => {
            container.appendChild(createMediaCard(item));
        });
    }
}

async function showAdminDashboard() {
    const { data: { user }, error } =
        await supabase.auth.getUser();

    if (error || !user || user.id !== OWNER_UID) {
        document.getElementById("loginSection").hidden = false;
        document.getElementById("dashboardSection").hidden = true;
        return;
    }

    document.getElementById("loginSection").hidden = true;
    document.getElementById("dashboardSection").hidden = false;

    await loadAdminMedia();
}

async function handleLogin(event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    showMessage("loginMessage", "Logging in...", true);

    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        showMessage("loginMessage", error.message);
        return;
    }

    if (data.user.id !== OWNER_UID) {
        await supabase.auth.signOut();
        showMessage("loginMessage", "Owner access only.");
        return;
    }

    showMessage("loginMessage", "Login successful.", true);
    await showAdminDashboard();
}

async function handleUpload(event) {
    event.preventDefault();

    const button = document.getElementById("uploadButton");

    try {
        const title = document.getElementById("newsTitle").value.trim();
        const category = document.getElementById("newsCategory").value;
        const fileInput = document.getElementById("mediaFile");
        const file = fileInput.files[0];

        if (!title || !category || !file) {
            showMessage(
                "uploadMessage",
                "Please enter title, select category and choose a file."
            );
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
            showMessage(
                "uploadMessage",
                "Unsupported file. Select JPG, PNG, WebP, GIF, MP4 or MOV."
            );
            return;
        }

        if (file.size > 50 * 1024 * 1024) {
            showMessage(
                "uploadMessage",
                "File is larger than 50 MB."
            );
            return;
        }

        const { data: { user }, error: authError } =
            await supabase.auth.getUser();

        if (authError || !user || user.id !== OWNER_UID) {
            showMessage(
                "uploadMessage",
                "Please log in with your owner account again."
            );
            return;
        }

        const extension = file.name.split(".").pop().toLowerCase();

        const safeTitle = title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");

        const uniqueName =
            Date.now() + "_" +
            crypto.randomUUID() + "_" +
            safeTitle + "." + extension;

        const filePath = category + "/" + uniqueName;

        button.disabled = true;
        button.textContent = "Uploading...";

        showMessage(
            "uploadMessage",
            "Uploading your media. Please wait...",
            true
        );

        const { error } = await supabase.storage
            .from(BUCKET_NAME)
            .upload(filePath, file, {
                cacheControl: "3600",
                upsert: false,
                contentType: file.type
            });

        if (error) {
            throw error;
        }

        showMessage(
            "uploadMessage",
            "Media uploaded successfully!",
            true
        );

        document.getElementById("uploadForm").reset();

        await loadAdminMedia();

    } catch (error) {
        console.error("Upload error:", error);

        showMessage(
            "uploadMessage",
            "Upload failed: " + (error.message || "Unknown error")
        );

    } finally {
        button.disabled = false;
        button.textContent = "Upload Media";
    }
}

async function loadAdminMedia() {
    const gallery = document.getElementById("adminGallery");

    if (!gallery) return;

    gallery.textContent = "Loading uploaded media...";

    const media = await getAllMedia();

    gallery.innerHTML = "";

    if (media.length === 0) {
        gallery.textContent = "No media uploaded yet.";
        return;
    }

    media.forEach(item => {
        gallery.appendChild(createMediaCard(item, true));
    });
}

async function handleLogout() {
    await supabase.auth.signOut();

    document.getElementById("loginSection").hidden = false;
    document.getElementById("dashboardSection").hidden = true;

    document.getElementById("loginForm").reset();
}

async function startWebsite() {
    if (isAdminPage) {
        const loginForm = document.getElementById("loginForm");
        const uploadForm = document.getElementById("uploadForm");
        const logoutButton = document.getElementById("logoutButton");

        if (!loginForm || !uploadForm || !logoutButton) {
            console.error("Admin page form elements are missing.");
            return;
        }

        loginForm.addEventListener("submit", handleLogin);
        uploadForm.addEventListener("submit", handleUpload);
        logoutButton.addEventListener("click", handleLogout);

        await showAdminDashboard();

    } else {
        await loadPublicMedia();
    }
}

startWebsite().catch(error => {
    console.error("Website error:", error);
});
