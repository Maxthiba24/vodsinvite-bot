module.exports = {
    name: 'voiceStateUpdate',
    async execute(oldState, newState, bot) {
        if (newState.member.user.bot) return;

        // Entrée en vocal
        if (!oldState.channelId && newState.channelId) {
            newState.member.voiceStart = Date.now();
            bot.logger.info(`[VOCAL] ${newState.member.user.tag} a rejoint ${newState.channel.name}`);
        } 
        // Sortie de vocal
        else if (oldState.channelId && !newState.channelId) {
            if (newState.member.voiceStart) {
                const durationMs = Date.now() - newState.member.voiceStart;
                const durationMin = Math.floor(durationMs / 60000);

                if (durationMin >= 1) {
                    await bot.db.addVoiceTime(newState.member.id, newState.guild.id, durationMin);
                    
                    // Récompense : 1 pièce toutes les 10 minutes
                    const coinsReward = Math.floor(durationMin / 10);
                    if (coinsReward > 0) {
                        await bot.db.addCoins(newState.member.id, newState.guild.id, coinsReward);
                        bot.logger.info(`[VOCAL] ${newState.member.user.tag} a gagné ${coinsReward} pièces pour ${durationMin} min en vocal`);
                    }

                    // Progression quête
                    await bot.handleQuestProgress(newState.member.id, newState.guild.id, 'voice', durationMin);
                }
                newState.member.voiceStart = null;
            }
        }
    }
};
