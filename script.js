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

// Cloudflare API connection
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

            } catch (error) {
                alert(error.message);
                deleteButton.disabled = false;
            }
        });

        card.appendChild(deleteButton);
    }

    return card;
}

// Load news on public homepage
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
        console.error("News loading error:", error);
        latest.textContent = "Unable to load news.";
    }
}

// Owner login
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

// Show owner dashboard
async function showAdminDashboard() {
    try {
        await loadAdminMedia();

        document.getElementById("loginSection").hidden = true;
        document.getElementById("dashboardSection").hidden = false;

    } catch (error) {
        adminToken = null;

        sessionStorage.removeItem(
            "newsn247_admin_token"
        );

        document.getElementById("loginSection").hidden = false;
        document.getElementById("dashboardSection").hidden = true;

        showMessage("loginMessage", error.message);
    }
}

// Load news in owner dashboard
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
        gallery.appendChild(
            createMediaCard(item, true)
        );
    });
}

// Publish news without media
async function handleUpload(event) {
    event.preventDefault();

    const title = document.getElementById("newsTitle").value.trim();

    const category = document.getElementById("newsCategory").value;

    const file = document.getElementById("mediaFile").files[0];

    if (!title || !category) {
        showMessage(
            "uploadMessage",
            "Please enter a news title and select a category."
        );
        return;
    }

    if (file) {
        showMessage(
            "uploadMessage",
            "Photo and video uploads are not enabled yet. Please leave the file field empty."
        );
        return;
    }

    const button = document.getElementById("uploadButton");

    button.disabled = true;

    showMessage(
        "uploadMessage",
        "Publishing news...",
        true
    );

    try {
        await apiRequest("/admin/news", {
            method: "POST",
            body: JSON.stringify({
                title: title,
                category: category,
                description: "",
                image_url: "",
                video_url: "",
                media_type: "image",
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

    } catch (error) {
        showMessage(
            "uploadMessage",
            error.message
        );

    } finally {
        button.disabled = false;
    }
}

// Owner logout
function handleLogout() {
    adminToken = null;

    sessionStorage.removeItem(
        "newsn247_admin_token"
    );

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

        loginForm.addEventListener(
            "submit",
            handleLogin
        );

        uploadForm.addEventListener(
            "submit",
            handleUpload
        );

        logoutButton.addEventListener(
            "click",
            handleLogout
        );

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
