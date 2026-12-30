import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

/* Supabase connection */
const SUPABASE_URL = "https://aovbcfbqkdfwjnlfzpjo.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_7NhbhcDoFqKacXWWceR-QA_HHnk9KYx";
const BUCKET_NAME = "news-media";

/* Only this account can upload and delete media */
const OWNER_UID = "7c6feccb-a8ae-41c3-929e-b57bf96a0941";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const categories = [
    { id: "national", label: "National" },
    { id: "international", label: "International" },
    { id: "politics", label: "Politics" },
    { id: "sports", label: "Sports" },
    { id: "entertainment", label: "Entertainment" },
    { id: "technology", label: "Technology" }
];

const ownerPanel = document.getElementById("ownerPanel");
const uploadPanel = document.getElementById("uploadPanel");
const loginForm = document.getElementById("loginForm");
const uploadForm = document.getElementById("uploadForm");
const mediaGallery = document.getElementById("mediaGallery");
const latestNews = document.getElementById("latestNews");
const categoryNews = document.getElementById("categoryNews");
const loginMessage = document.getElementById("loginMessage");
const uploadMessage = document.getElementById("uploadMessage");
const mediaInput = document.getElementById("mediaInput");

let currentUser = null;
let allMedia = [];
let activeFilter = "all";

function isOwner() {
    return Boolean(currentUser && currentUser.id === OWNER_UID);
}

function showMessage(element, message, isError = false) {
    element.textContent = message;
    element.style.color = isError ? "#b00020" : "#18733b";
}

function slugify(value) {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 65) || "news";
}

function titleFromFileName(fileName) {
    const withoutExtension = fileName.replace(/\.[^.]+$/, "");
    const parts = withoutExtension.split("_");
    const slug = parts.slice(2).join("_") || withoutExtension;

    return slug
        .replace(/-/g, " ")
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function categoryLabel(categoryId) {
    return categories.find(item => item.id === categoryId)?.label || categoryId;
}

function formatDate(value) {
    if (!value) return "";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function createMediaElement(item) {
    const isVideo = item.contentType?.startsWith("video/") ||
        /\.(mp4|mov)$/i.test(item.name);

    const element = document.createElement(isVideo ? "video" : "img");
    element.src = item.publicUrl;

    if (isVideo) {
        element.controls = true;
        element.playsInline = true;
        element.preload = "metadata";
    } else {
        element.alt = item.title;
        element.loading = "lazy";
    }

    return element;
}

function makeNewsCard(item) {
    const card = document.createElement("article");
    card.className = "news-card";

    card.appendChild(createMediaElement(item));

    const content = document.createElement("div");
    content.className = "news-card-content";

    const category = document.createElement("span");
    category.className = "media-category";
    category.textContent = categoryLabel(item.category);

    const title = document.createElement("h3");
    title.textContent = item.title;

    const date = document.createElement("time");
    date.textContent = formatDate(item.createdAt);

    content.append(category, title, date);
    card.appendChild(content);

    return card;
}

function makeGalleryCard(item) {
    const card = document.createElement("article");
    card.className = "media-card";

    card.appendChild(createMediaElement(item));

    const content = document.createElement("div");
    content.className = "media-card-content";

    const category = document.createElement("span");
    category.className = "media-category";
    category.textContent = categoryLabel(item.category);

    const title = document.createElement("h3");
    title.textContent = item.title;

    const date = document.createElement("time");
    date.textContent = formatDate(item.createdAt);

    content.append(category, title, date);

    if (isOwner()) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteMedia(item, deleteButton);
        });

        content.appendChild(deleteButton);
    }

    card.appendChild(content);

    return card;
}

function renderMedia() {
    latestNews.replaceChildren();
    categoryNews.replaceChildren();
    mediaGallery.replaceChildren();

    if (allMedia.length === 0) {
        latestNews.innerHTML =
            '<p class="empty-message">No news has been published yet.</p>';

        categoryNews.innerHTML =
            '<p class="empty-message">News uploaded by the owner will appear in its category here.</p>';

        mediaGallery.innerHTML =
            '<p class="empty-message">No images or videos uploaded yet.</p>';

        return;
    }

    /* Show the six newest uploads in Latest News */
    allMedia.slice(0, 6).forEach(item => {
        latestNews.appendChild(makeNewsCard(item));
    });

    /* Automatically display uploads in their selected categories */
    categories.forEach(category => {
        const matching = allMedia.filter(
            item => item.category === category.id
        );

        const block = document.createElement("section");
        block.className = "category-block";
        block.id = `category-${category.id}`;

        const heading = document.createElement("h3");
        heading.textContent = `${category.label} News`;

        block.appendChild(heading);

        if (matching.length === 0) {
            const empty = document.createElement("p");
            empty.className = "empty-message";
            empty.textContent =
                `No ${category.label.toLowerCase()} news published yet.`;

            block.appendChild(empty);
        } else {
            const grid = document.createElement("div");
            grid.className = "news-grid";

            matching.forEach(item => {
                grid.appendChild(makeNewsCard(item));
            });

            block.appendChild(grid);
        }

        categoryNews.appendChild(block);
    });

    /* Display media according to the selected filter */
    const visible = activeFilter === "all"
        ? allMedia
        : allMedia.filter(item => item.category === activeFilter);

    if (visible.length === 0) {
        mediaGallery.innerHTML =
            '<p class="empty-message">There are no uploads in this category yet.</p>';
    } else {
        visible.forEach(item => {
            mediaGallery.appendChild(makeGalleryCard(item));
        });
    }
}

async function loadMedia() {
    mediaGallery.innerHTML =
        '<p class="empty-message">Loading published media…</p>';

    try {
        const results = await Promise.all(
            categories.map(async category => {
                const { data, error } = await supabase.storage
                    .from(BUCKET_NAME)
                    .list(category.id, {
                        limit: 100,
                        sortBy: {
                            column: "created_at",
                            order: "desc"
                        }
                    });

                if (error) throw error;

                return (data || [])
                    .filter(file =>
                        file.name && !file.name.startsWith(".")
                    )
                    .map(file => {
                        const path = `${category.id}/${file.name}`;

                        const { data: urlData } = supabase.storage
                            .from(BUCKET_NAME)
                            .getPublicUrl(path);

                        return {
                            name: file.name,
                            path,
                            category: category.id,
                            title: titleFromFileName(file.name),
                            createdAt: file.created_at || file.updated_at || null,
                            contentType:
                                file.metadata?.mimetype ||
                                file.metadata?.contentType ||
                                "",
                            publicUrl: urlData.publicUrl
                        };
                    });
            })
        );

        allMedia = results.flat().sort((a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime()
        );

        renderMedia();

    } catch (error) {
        console.error("Could not load media:", error);

        mediaGallery.innerHTML =
            '<p class="empty-message">Could not load news media. Please check your Supabase Storage policies and refresh.</p>';

        latestNews.innerHTML =
            '<p class="empty-message">News is temporarily unavailable.</p>';
    }
}

async function updateOwnerView() {
    const owner = isOwner();

    ownerPanel.hidden = owner;
    uploadPanel.hidden = !owner;

    renderMedia();
}

/* OWNER LOGIN */
loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    showMessage(loginMessage, "Signing in…");

    const email = document.getElementById("ownerEmail").value.trim();
    const password = document.getElementById("ownerPassword").value;

    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        showMessage(loginMessage, error.message, true);
        return;
    }

    currentUser = data.user;

    if (!isOwner()) {
        await supabase.auth.signOut();
        currentUser = null;

        showMessage(
            loginMessage,
            "This account is not authorized as the website owner.",
            true
        );

        await updateOwnerView();
        return;
    }

    loginForm.reset();

    showMessage(loginMessage, "Owner login successful.");

    await updateOwnerView();
    await loadMedia();
});

/* OWNER LOGOUT */
document.getElementById("logoutButton").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
        showMessage(uploadMessage, error.message, true);
        return;
    }

    currentUser = null;

    showMessage(loginMessage, "You have logged out.");

    await updateOwnerView();
    await loadMedia();
});

/* UPLOAD NEWS IMAGE OR VIDEO */
uploadForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isOwner()) {
        showMessage(
            uploadMessage,
            "Please sign in with the owner account first.",
            true
        );
        return;
    }

    const title = document.getElementById("newsTitle").value.trim();
    const category = document.getElementById("newsCategory").value;
    const file = mediaInput.files[0];
    const publishButton = document.getElementById("publishButton");

    if (!title || !file) {
        showMessage(
            uploadMessage,
            "Please enter a title and choose a file.",
            true
        );
        return;
    }

    if (file.size > 50 * 1024 * 1024) {
        showMessage(
            uploadMessage,
            "The file is larger than 50 MB.",
            true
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
            uploadMessage,
            "This file type is not supported. Use JPG, PNG, WebP, GIF, MP4 or MOV.",
            true
        );
        return;
    }

    publishButton.disabled = true;
    publishButton.textContent = "Publishing…";

    showMessage(uploadMessage, "Uploading your news media…");

    const extension = file.name.includes(".")
        ? file.name.split(".").pop().toLowerCase()
        : "file";

    const safeName =
        `${Date.now()}_${crypto.randomUUID()}_${slugify(title)}.${extension}`;

    const path = `${category}/${safeName}`;

    const { error } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type
        });

    publishButton.disabled = false;
    publishButton.textContent = "Publish News";

    if (error) {
        console.error("Upload failed:", error);

        showMessage(
            uploadMessage,
            `Upload failed: ${error.message}`,
            true
        );

        return;
    }

    uploadForm.reset();

    showMessage(
        uploadMessage,
        "News published successfully. It is now visible to everyone."
    );

    activeFilter = "all";

    document.querySelectorAll(".filter-button").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.filter === "all"
        );
    });

    await loadMedia();
});

/* DELETE MEDIA - OWNER ONLY */
async function deleteMedia(item, button) {
    if (!isOwner()) {
        alert("Only the owner can delete news.");
        return;
    }

    if (!confirm(`Delete "${item.title}"? This cannot be undone.`)) {
        return;
    }

    button.disabled = true;

    const { error } = await supabase.storage
        .from(BUCKET_NAME)
        .remove([item.path]);

    if (error) {
        console.error("Delete failed:", error);

        alert(`Could not delete media: ${error.message}`);

        button.disabled = false;
        return;
    }

    allMedia = allMedia.filter(
        media => media.path !== item.path
    );

    renderMedia();
}

/* CATEGORY FILTER BUTTONS */
document.getElementById("categoryFilters").addEventListener("click", event => {
    const button = event.target.closest("button[data-filter]");

    if (!button) return;

    activeFilter = button.dataset.filter;

    document.querySelectorAll(".filter-button").forEach(item => {
        item.classList.toggle("active", item === button);
    });

    renderMedia();
});

/* READ LATEST NEWS BUTTON */
document.getElementById("latestButton").addEventListener("click", () => {
    document.getElementById("latest").scrollIntoView({
        behavior: "smooth"
    });
});

/* RESTORE OWNER SESSION AND LOAD PUBLIC MEDIA */
const { data: sessionData } = await supabase.auth.getSession();

currentUser = sessionData.session?.user || null;

if (currentUser && currentUser.id !== OWNER_UID) {
    await supabase.auth.signOut();
    currentUser = null;
}

await updateOwnerView();
await loadMedia();

/* CHECK LOGIN CHANGES */
supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;

    if (currentUser && currentUser.id !== OWNER_UID) {
        currentUser = null;
        void supabase.auth.signOut();
    }

    void updateOwnerView();
});
