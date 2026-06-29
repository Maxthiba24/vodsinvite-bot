module.exports = {
    name: 'guildMemberRemove',
    async execute(member, bot) {
        const guildId = member.guild.id;
        const invite = await bot.db.getInviteByInvited(member.id, guildId);

        await bot.db.markInviteLeft(member.id, guildId);
        bot.logger.info(`${member.user.tag} a quitté ${member.guild.name}`);

        if (invite && !invite.has_left) {
            const inviter = await bot.client.users.fetch(invite.inviter_id).catch(() => null);
            if (inviter) {
                await bot.db.run('UPDATE users SET coins = MAX(0, coins - ?) WHERE user_id = ? AND guild_id = ?', [invite.coins_earned, inviter.id, guildId]);
                const inviteCount = await bot.db.getUserInviteCount(inviter.id, guildId);

                const { createEmbed } = require('../utils/embeds');
                const logEmbed = createEmbed({
                    title: '📤 Départ d\'un membre',
                    description: `<@${member.id}> (${member.user.username}) a quitté le serveur. Il avait été invité par <@${inviter.id}> qui a maintenant **${inviteCount}** invitations.\n\n${invite.coins_earned} crédits retirés à ${inviter.username}`,
                    color: 0xff4757
                });
                bot.logEmbedToGuild(guildId, logEmbed);
            }
        }
    }
};
