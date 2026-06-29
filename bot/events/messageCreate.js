module.exports = {
    name: 'messageCreate',
    async execute(message, bot) {
        if (message.author.bot) return;

        if (!message.guild) {
            if (message.content.trim().toUpperCase() === 'LIEN') {
                const { createEmbed } = require('../utils/embeds');
                const embed = createEmbed({
                    title: '🔗 Comment avoir votre lien ?',
                    description: `Le système est désormais **automatique** ! 🚀\n\n1. Allez sur le serveur.\n2. Faites un clic droit.\n3. Cliquez sur **"Inviter des gens"**.\n\n**Tout lien que vous créez est automatiquement lié à votre compte !**`,
                    color: 0x3498db
                });
                await message.author.send({ embeds: [embed] }).catch(() => { });
            }
            return;
        }

        const restrictedChannelId = '1310942203937292318';
        if (message.channel.id === restrictedChannelId && message.author.id !== bot.client.user.id) {
            await message.delete().catch(() => { });
        }

        await bot.handleQuestProgress(message.author.id, message.guild.id, 'messages', 1);
    }
};
