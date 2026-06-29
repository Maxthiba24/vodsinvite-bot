const { createCanvas, loadImage, registerFont } = require('canvas');
const path = require('path');

class ImageGenerator {
    static async createProfileCard(user, stats, coins, teamName) {
        const canvas = createCanvas(700, 250);
        const ctx = canvas.getContext('2d');

        // Background
        ctx.fillStyle = '#23272a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Border
        ctx.strokeStyle = '#5865f2';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

        // Avatar
        const avatar = await loadImage(user.displayAvatarURL({ extension: 'png', size: 128 }));
        ctx.save();
        ctx.beginPath();
        ctx.arc(100, 125, 64, 0, Math.PI * 2, true);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(avatar, 36, 61, 128, 128);
        ctx.restore();

        // Text
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText(user.username, 200, 80);

        ctx.font = '24px sans-serif';
        ctx.fillStyle = '#b9bbbe';
        ctx.fillText(`Solde: ${coins.toLocaleString()} pièces`, 200, 120);
        ctx.fillText(`Invitations: ${stats.valid} valides / ${stats.total} total`, 200, 155);
        ctx.fillText(`Team: ${teamName || 'Aucune'}`, 200, 190);

        // Progress Bar (Level/Coins)
        const progress = Math.min(1, coins / 2000);
        ctx.fillStyle = '#40444b';
        ctx.fillRect(200, 210, 450, 20);
        ctx.fillStyle = '#5865f2';
        ctx.fillRect(200, 210, 450 * progress, 20);

        return canvas.toBuffer();
    }
}

module.exports = ImageGenerator;
