module.exports = {
    name: 'guildMemberAdd',
    async execute(member, bot) {
        await bot.queue.add(async () => {
            try {
                const guild = member.guild;
                await new Promise(resolve => setTimeout(resolve, 1500));
                
                const newInvites = await guild.invites.fetch();
                const oldInvites = bot.inviteCache.get(guild.id);

                let inviter = null;
                let usedInvite = null;
                let isVanity = false;

                if (oldInvites) {
                    for (const [code, invite] of newInvites) {
                        const oldInvite = oldInvites.get(code);
                        const oldUses = oldInvite ? oldInvite.uses : 0;
                        if (invite.uses > oldUses) {
                            usedInvite = invite;
                            inviter = invite.inviter;
                            break;
                        }
                    }

                    if (!usedInvite && guild.features.includes('VANITY_URL')) {
                        const newVanity = await guild.fetchVanityData().catch(() => null);
                        const oldVanityUses = bot.vanityCache.get(guild.id) || 0;
                        if (newVanity && newVanity.uses > oldVanityUses) {
                            isVanity = true;
                            bot.vanityCache.set(guild.id, newVanity.uses);
                        }
                    }

                    if (!usedInvite && !isVanity && newInvites.size > oldInvites.size) {
                        for (const [code, invite] of newInvites) {
                            if (!oldInvites.has(code) && invite.uses > 0) {
                                usedInvite = invite;
                                inviter = invite.inviter;
                                break;
                            }
                        }
                    }
                }

                bot.inviteCache.set(guild.id, new Map(newInvites.map(invite => [invite.code, invite])));

                // Message de bienvenue salon
                const settings = await bot.db.getGuildSettings(guild.id);
                const { createEmbed } = require('../utils/embeds');
                const welcomeData = settings.welcome_message ? JSON.parse(settings.welcome_message) : null;
                const welcomeEmbed = createEmbed({
                    title: welcomeData?.title || '👋 Bienvenue !',
                    description: (welcomeData?.description || 'Ravi de vous voir ici, {user} !').replace('{user}', member.user.toString()),
                    color: 0x2ecc71,
                    thumbnail: member.user.displayAvatarURL()
                });

                const invitationChannelId = '1310942203937292318';
                const channel = guild.channels.cache.get(invitationChannelId) || guild.systemChannel;
                if (channel) await channel.send({ embeds: [welcomeEmbed] }).catch(() => { });

                if (inviter && inviter.id !== member.id) {
                    const accountAgeDays = Math.floor((Date.now() - member.user.createdTimestamp) / (1000 * 60 * 60 * 24));
                    if (settings.min_account_age > 0 && accountAgeDays < settings.min_account_age) {
                        bot.logToGuild(guild.id, `🛡️ **Anti-Alt** : \`${member.user.tag}\` ignoré (Compte trop jeune).`);
                    } else {
                        const history = await bot.db.getUserHistory(member.id, guild.id);
                        if (history) {
                            bot.logToGuild(guild.id, `✨ **Re-join** : \`${member.user.tag}\` ignoré (Déjà venu).`);
                        } else {
                            await bot.handleInviteReward(member, inviter, usedInvite);
                        }
                    }
                }
                
                await bot.sendWelcomeMessage(member, inviter);

            } catch (error) {
                bot.logger.error('Erreur guildMemberAdd:', error);
            }
        });
    }
};
