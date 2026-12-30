
/* LATEST NEWS */

function showLatestNews() {

    alert(
        "Welcome to NewzsN 24×7!\n\n" +
        "Latest news will appear here."
    );

}


/* READ NEWS */

function readNews(category) {

    alert(
        "You selected:\n\n" +
        category +
        "\n\nFull news article will be available here."
    );

}


/* MEDIA UPLOAD */

const imageInput = document.getElementById("imageInput");

const videoInput = document.getElementById("videoInput");

const mediaGallery = document.getElementById("mediaGallery");


/* DISPLAY MEDIA */

function displayMedia(files, type) {

    if (!mediaGallery) return;

    const emptyMessage =
        mediaGallery.querySelector(".empty-message");

    if (emptyMessage) {
        emptyMessage.remove();
    }

    for (const file of files) {

        if (file.size > 100 * 1024 * 1024) {

            alert(
                file.name +
                " is larger than 100 MB."
            );

            continue;

        }

        const mediaURL = URL.createObjectURL(file);

        const card = document.createElement("div");

        card.className = "media-card";

        let media;


        /* IMAGE */

        if (type === "image") {

            media = document.createElement("img");

            media.src = mediaURL;

            media.alt = file.name;

        }


        /* VIDEO */

        else {

            media = document.createElement("video");

            media.src = mediaURL;

            media.controls = true;

            media.playsInline = true;

            media.preload = "metadata";

        }


        /* DELETE BUTTON */

        const deleteButton = document.createElement("button");

        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function () {

            URL.revokeObjectURL(mediaURL);

            card.remove();

            if (mediaGallery.children.length === 0) {

                mediaGallery.innerHTML =
                    '<p class="empty-message">' +
                    'No images or videos uploaded yet.' +
                    '</p>';

            }

        });


        /* ADD TO GALLERY */

        card.appendChild(media);

        card.appendChild(deleteButton);

        mediaGallery.appendChild(card);

    }

}


/* IMAGE UPLOAD BUTTON */

if (imageInput) {

    imageInput.addEventListener("change", function () {

        displayMedia(this.files, "image");

        this.value = "";

    });

}


/* VIDEO UPLOAD BUTTON */

if (videoInput) {

    videoInput.addEventListener("change", function () {

        displayMedia(this.files, "video");

        this.value = "";

    });

}
