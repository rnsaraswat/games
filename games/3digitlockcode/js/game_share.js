// Reusable Game Canvas + Score Share Utility for Ravindra Games Hub
window.RavindraGameShare = (() => {
    async function shareCanvasResult({
        canvas,
        gameName = "Tangram Puzzle",
        score = 0,
        levelLabel = "",
        hubName = "Ravindra Games Hub",
        gameUrl = window.location.href
    }) {
        if (!canvas) return;

        // 1. Create an offscreen canvas to add clean branding & score header on the screenshot
        const paddingTop = 64;
        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = canvas.width;
        exportCanvas.height = canvas.height + paddingTop;
        const ctx = exportCanvas.getContext("2d");

        // Background
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

        // Top branding banner
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(0, 0, exportCanvas.width, paddingTop);

        ctx.fillStyle = "#38bdf8";
        ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`${hubName} • ${gameName}`, 20, 28);

        ctx.fillStyle = "#fbbf24";
        ctx.font = "bold 17px system-ui, -apple-system, sans-serif";
        const subInfo = levelLabel ? `${levelLabel}  |  Score: ${score}` : `Score: ${score}`;
        ctx.fillText(subInfo, 20, 52);

        // Draw the actual game canvas (shape + all 7 pieces) below header
        ctx.drawImage(canvas, 0, paddingTop);

        // 2. Build share message
        const shareText =
            `🎮 ${gameName}${levelLabel ? ` (${levelLabel})` : ""}\n` +
            `🏆 Score: ${score}\n` +
            `🔥 Can you beat my score?\n` +
            `🕹️ Play at ${hubName}: ${gameUrl}`;

        // 3. Convert canvas to PNG File and trigger native Web Share API
        return new Promise(resolve => {
            exportCanvas.toBlob(async blob => {
                if (!blob) {
                    resolve(false);
                    return;
                }

                const fileName = `${gameName.toLowerCase().replace(/\s+/g, "_")}_score.png`;
                const imageFile = new File([blob], fileName, { type: "image/png" });

                // Check if browser supports sharing files + text (Android/iOS/Edge/Safari)
                if (navigator.canShare && navigator.canShare({ files: [imageFile] })) {
                    try {
                        await navigator.share({
                            title: `${gameName} - ${hubName}`,
                            text: shareText,
                            files: [imageFile]
                        });
                        resolve(true);
                        return;
                    } catch (err) {
                        if (err.name === "AbortError") {
                            resolve(false);
                            return;
                        }
                    }
                }

                // Fallback for Desktop browsers without file-share support:
                // Copy share text + download the PNG image automatically
                try {
                    if (navigator.clipboard) {
                        await navigator.clipboard.writeText(shareText);
                    }
                } catch (_) { }

                const link = document.createElement("a");
                link.href = URL.createObjectURL(blob);
                link.download = fileName;
                link.click();
                URL.revokeObjectURL(link.href);

                alert("Screenshot download ho gaya hai aur Share Text clipboard par copy ho gaya hai! Ab aap kahin bhi paste karke share kar sakte hain.");
                resolve(true);
            }, "image/png");
        });
    }

    return { shareCanvasResult };
})();