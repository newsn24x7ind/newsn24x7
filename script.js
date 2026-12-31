const API_URL =
    "https://newsn247-api.newsn24x7ind.workers.dev";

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

const isAdminPage =
    window.location.pathname.endsWith("admin.html");

let adminToken = sessionStorage.getItem(
    "newsn247_admin_token"
);

// Display messages
function showMessage(id, message, success = false) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "green" : "red";
}

// Cloudflare API request
async function apiRequest(path, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
    }

    const response = await fetch(API_URL + path, {
        ...options,
        headers
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error || data.message || "Request failed."
        );
    }

    return data;
}

// Upload image or video to Cloudinary
async function uploadToCloudinary(file) {
    if (!file) {
        return {
            url: "",
            type: null
        };
    }

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");

    if (!isImage && !isVideo) {
        throw new Error("Please select an image or video file.");
    }

    if (file.size > 50 * 1024 * 1024) {
        throw new Error("File size must be 50 MB or less.");
    }

    const resourceType = isVideo ? "video" : "image";

    // Get secure upload signature from Cloudflare
    const signatureData = await apiRequest(
        "/admin/cloudinary-signature",
        {
            method: "POST",
            body: JSON.stringify({})
        }
    );

    // Prepare Cloudinary upload
    const formData = new FormData();

    formData.append("file", file);
    formData.append("api_key", signatureData.api_key);
    formData.append("timestamp", signatureData.timestamp);
    formData.append("folder", signatureData.folder);
    formData.append("signature", signatureData.signature);

    const cloudinaryUrl =
        `https://api.cloudinary.com/v1_1/${signatureData.cloud_name}/${resourceType}/upload`;

    const response = await fetch(cloudinaryUrl, {
        method: "POST",
        body: formData
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.error?.message || "Cloudinary upload failed."
        );
    }

    return {
        url: result.secure_url,
        type: resourceType === "video" ? "video" : "image"
    };
}

// Create news card
function createMediaCard(item, showDelete = false) {
    const card = document.createElement("article");
    card.className = "media-card";

    const isVideo = item.media_type === "video";

    const mediaUrl = isVideo
        ? item.video_url
        : item.image_url;

    if (mediaUrl) {
        const media = document.createElement(
            isVideo ? "video" : "img"
        );

        media.src = mediaUrl;

        if (isVideo) {
            media.controls = true;
            media.preload = "metadata";
            media.playsInline = true;
        } else {
            media.alt = item.title || "News image";
            media.loading = "lazy";
        }

        card.appendChild(media);
    }

    const heading = document.createElement("h3");
    heading.textContent = item.title || "Untitled news";

    const category = document.createElement("p");
    category.className = "category-name";
    category.textContent = item.category || "";

    card.append(heading, category);

    if (item.description) {
        const description = document.createElement("p");
        description.className = "news-description";
        description.textContent = item.description;
        card.appendChild(description);
    }

    if (item.content) {
        const details = document.createElement("details");
        details.className = "news-article";

        const summary = document.createElement("summary");
        summary.textContent = "Read Full Article";

        const article = document.createElement("p");
        article.className = "news-content";
        article.textContent = item.content;

        details.append(summary, article);
        card.appendChild(details);
    }

    // Admin delete button
    if (showDelete) {
        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.className = "delete-button";
        deleteButton.textContent = "Delete News";

        deleteButton.addEventListener("click", async () => {
            if (!confirm("Are you sure you want to delete this news?")) {
                return;
            }

            deleteButton.disabled = true;

            try {
                await apiRequest(
                    `/admin/news/${item.id}`,
                    { method: "DELETE" }
                );

                await loadAdminMedia();
                await loadPublicMedia();

            } catch (error) {
                alert(error.message);
                deleteButton.disabled = false;
            }
        });

        card.appendChild(deleteButton);
    }

    return card;
}

// Load public news
async function loadPublicMedia() {
    const latest = document.getElementById("latestNews");

    if (!latest) return;

    latest.textContent = "Loading latest news...";

    try {
        const allNews = await apiRequest("/news");

        latest.innerHTML = "";

        if (allNews.length === 0) {
            latest.textContent = "No news uploaded yet.";
        }

        allNews.slice(0, 6).forEach(item => {
            latest.appendChild(createMediaCard(item));
        });

        for (const category of categories) {
            const container = document.getElementById(
                categoryContainers[category]
            );

            if (!container) continue;

            container.innerHTML = "";

            const filtered = allNews.filter(
                item => item.category === category
            );

            if (filtered.length === 0) {
                container.textContent =
                    "No news available in this category.";
            }

            filtered.slice(0, 6).forEach(item => {
                container.appendChild(createMediaCard(item));
            });
        }

    } catch (error) {
        console.error("Public news error:", error);
        latest.textContent = "Unable to load news.";
    }
}

// Admin login
async function handleLogin(event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const loginButton = document.getElementById("loginButton");

    loginButton.disabled = true;

    showMessage("loginMessage", "Logging in...", true);

    try {
        const result = await apiRequest("/admin/login", {
            method: "POST",
            body: JSON.stringify({
                email,
                password
            })
        });

        if (!result.token) {
            throw new Error("Login token was not received.");
        }

        adminToken = result.token;

        sessionStorage.setItem(
            "newsn247_admin_token",
            adminToken
        );

        document.getElementById("loginForm").reset();

        await showAdminDashboard();

    } catch (error) {
        showMessage("loginMessage", error.message);
    } finally {
        loginButton.disabled = false;
    }
}

// Open admin dashboard
async function showAdminDashboard() {
    try {
        await loadAdminMedia();

        document.getElementById("loginSection").hidden = true;
        document.getElementById("dashboardSection").hidden = false;

    } catch (error) {
        adminToken = null;

        sessionStorage.removeItem("newsn247_admin_token");

        document.getElementById("loginSection").hidden = false;
        document.getElementById("dashboardSection").hidden = true;

        showMessage("loginMessage", error.message);
    }
}

// Load admin news
async function loadAdminMedia() {
    const gallery = document.getElementById("adminGallery");

    if (!gallery) return;

    gallery.textContent = "Loading news...";

    const news = await apiRequest("/admin/news");

    gallery.innerHTML = "";

    if (news.length === 0) {
        gallery.textContent = "No news records available yet.";
        return;
    }

    news.forEach(item => {
        gallery.appendChild(createMediaCard(item, true));
    });
}

// Publish news with Cloudinary media
async function handleUpload(event) {
    event.preventDefault();

    const title =
        document.getElementById("newsTitle").value.trim();

    const category =
        document.getElementById("newsCategory").value;

    const description =
        document.getElementById("newsDescription").value.trim();

    const content =
        document.getElementById("newsContent").value.trim();

    const mediaInput =
        document.getElementById("mediaFile");

    const file = mediaInput?.files?.[0] || null;

    if (!title) {
        showMessage("uploadMessage", "Please enter a news title.");
        return;
    }

    if (!category) {
        showMessage("uploadMessage", "Please select a news category.");
        return;
    }

    if (!description) {
        showMessage("uploadMessage", "Please enter a short description.");
        return;
    }

    if (!content) {
        showMessage("uploadMessage", "Please enter the full news article.");
        return;
    }

    const button = document.getElementById("uploadButton");

    button.disabled = true;

    try {
        let media = {
            url: "",
            type: null
        };

        if (file) {
            showMessage(
                "uploadMessage",
                "Uploading media to Cloudinary...",
                true
            );

            media = await uploadToCloudinary(file);
        }

        showMessage(
            "uploadMessage",
            "Publishing news...",
            true
        );

        await apiRequest("/admin/news", {
            method: "POST",
            body: JSON.stringify({
                title,
                category,
                description,
                content,
                image_url: media.type === "image" ? media.url : "",
                video_url: media.type === "video" ? media.url : "",
                media_type: media.type,
                status: "published"
            })
        });

        document.getElementById("uploadForm").reset();

        showMessage(
            "uploadMessage",
            "News published successfully!",
            true
        );

        await loadAdminMedia();
        await loadPublicMedia();

    } catch (error) {
        showMessage(
            "uploadMessage",
            error.message
        );

    } finally {
        button.disabled = false;
    }
}

// Admin logout
function handleLogout() {
    adminToken = null;

    sessionStorage.removeItem("newsn247_admin_token");

    document.getElementById("loginSection").hidden = false;
    document.getElementById("dashboardSection").hidden = true;

    document.getElementById("loginForm").reset();
}

// Start website
async function startWebsite() {
    if (isAdminPage) {
        const loginForm = document.getElementById("loginForm");
        const uploadForm = document.getElementById("uploadForm");
        const logoutButton = document.getElementById("logoutButton");

        if (!loginForm || !uploadForm || !logoutButton) {
            console.error("Admin page elements are missing.");
            return;
        }

        loginForm.addEventListener("submit", handleLogin);

        uploadForm.addEventListener("submit", handleUpload);

        logoutButton.addEventListener("click", handleLogout);

        if (adminToken) {
            await showAdminDashboard();
        }

    } else {
        await loadPublicMedia();
    }
}

startWebsite().catch(error => {
    console.error("Website error:", error);
});
