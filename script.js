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

function createMediaCard(item) {
    const card = document.createElement("article");
    card.className = "media-card";

    const isVideo = item.media_type === "video";

    const media = document.createElement(
        isVideo ? "video" : "img"
    );

    media.src = isVideo ? item.video_url : item.image_url;

    if (isVideo) {
        media.controls = true;
        media.preload = "metadata";
    } else {
        media.alt = item.title || "News image";
        media.loading = "lazy";
    }

    const heading = document.createElement("h3");
    heading.textContent = item.title || "Untitled news";

    const category = document.createElement("p");
    category.className = "category-name";
    category.textContent = item.category || "";

    card.append(media, heading, category);

    return card;
}

async function getAllMedia() {
    const response = await fetch(`${API_URL}/news`);

    if (!response.ok) {
        throw new Error("Unable to load news from Cloudflare.");
    }

    return await response.json();
}

async function loadPublicMedia() {
    const latest = document.getElementById("latestNews");

    if (!latest) return;

    latest.textContent = "Loading latest news...";

    try {
        const allNews = await getAllMedia();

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
        latest.textContent = "Unable to load news. Please try again later.";
    }
}

async function startWebsite() {
    if (isAdminPage) {
        console.log(
            "Cloudflare admin migration is not yet complete."
        );
        return;
    }

    await loadPublicMedia();
}

startWebsite().catch(error => {
    console.error("Website error:", error);
});
