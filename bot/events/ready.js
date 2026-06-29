const { ActivityType, registerCommands } = require('discord.js');
const cron = require('node-cron');

module.exports = {
    name: 'ready',
    once: true,
    async execute(client, bot) {
        bot.logger.info(`✅ Bot connecté en tant que ${client.user.tag}`);

        // Statut du bot
        client.user.setStatus('invisible');
        client.user.setActivity({
            name: '📊 /invites - Rejoins l\'aventure !',
            type: ActivityType.Watching
        });

        // Cache des invitations
        await bot.cacheInvites();

        // Synchronisation des commandes
        const mainGuildId = '1198646731760488638';
        const { registerCommands } = require('../utils/helpers');
        await registerCommands(client, bot.commands, mainGuildId);
        await registerCommands(client, bot.commands);

        // Envoi de l'embed de statut
        bot.sendStatusEmbed('1149699145842565243');

        // Tâches planifiées
        cron.schedule('0 0 * * *', () => bot.db.backup());
        cron.schedule('0 * * * *', () => bot.checkExpiredRoles());
        cron.schedule('0 0 * * *', () => bot.db.resetDailyQuests());
        
        bot.checkExpiredRoles(); // Exécuter une fois au démarrage

        bot.logger.info('🚀 Bot complètement initialisé');
    }
};
