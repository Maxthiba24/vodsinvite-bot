const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const { config } = require('dotenv');
const path = require('path');
const fs = require('fs');
const winston = require('winston');
const i18n = require('i18n');
const Database = require('./database');
const EventLoader = require('./utils/EventLoader');

// Configuration
config({ path: path.join(__dirname, '../.env') });

class InviteBot {
    constructor() {
        this.logger = winston.createLogger({
            level: 'info',
            format: winston.format.combine(
                winston.format.timestamp(),
                winston.format.colorize(),
                winston.format.printf(({ timestamp, level, message }) => `${timestamp} [${level}]: ${message}`)
            ),
            transports: [
                new winston.transports.File({ filename: 'bot/logs/error.log', level: 'error' }),
                new winston.transports.File({ filename: 'bot/logs/combined.log' }),
                new winston.transports.Console()
            ]
        });

        this.client = new Client({
            intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildMembers,
                GatewayIntentBits.GuildInvites,
                GatewayIntentBits.GuildMessages,
                GatewayIntentBits.MessageContent,
                GatewayIntentBits.GuildVoiceStates,
                GatewayIntentBits.DirectMessages
            ],
            partials: [Partials.Channel, Partials.Message]
        });

        this.db = new Database();
        this.commands = new Collection();
        this.inviteCache = new Map();
        this.vanityCache = new Map();
        this.cooldowns = new Collection();
        
        const PQueue = require('p-queue').default || require('p-queue');
        this.queue = new PQueue({ concurrency: 1 });

        i18n.configure({
            locales: ['fr', 'en'],
            directory: path.join(__dirname, 'locales'),
            defaultLocale: 'fr',
            objectNotation: true
        });

        this.init();
    }

    async init() {
        try {
            await this.db.init();
            await this.loadCommands();
            
            const eventLoader = new EventLoader(this);
            eventLoader.load();

            this.setupVoiceTracking();

            await this.client.login(process.env.DISCORD_TOKEN);
        } catch (error) {
            this.logger.error('Erreur initialisation bot:', error);
            process.exit(1);
        }
    }

    async loadCommands() {
        const commandsPath = path.join(__dirname, 'commands');
        const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

        for (const file of commandFiles) {
            const command = require(path.join(commandsPath, file));
            this.commands.set(command.data.name, command);
        }
        this.logger.info(`${this.commands.size} commandes chargées`);
    }

    async cacheInvites() {
        for (const [guildId, guild] of this.client.guilds.cache) {
            try {
                const invites = await guild.invites.fetch();
                this.inviteCache.set(guildId, new Map(invites.map(invite => [invite.code, invite])));
                
                if (guild.features.includes('VANITY_URL')) {
                    const vanity = await guild.fetchVanityData().catch(() => null);
                    if (vanity) this.vanityCache.set(guildId, vanity.uses);
                }
            } catch (error) {
                this.logger.error(`Erreur cache invitations ${guild.name}:`, error);
            }
        }
    }

    async handleInviteReward(member, inviter, invite) {
        const guildId = member.guild.id;
        const settings = await this.db.getGuildSettings(guildId);
        const coinsEarned = settings.coins_per_invite || 20;

        // Ajouter l'invitation en DB
        await this.db.addInvite({
            guild_id: guildId,
            inviter_id: inviter.id,
            invited_id: member.id,
            code: invite ? invite.code : 'VANITY',
            coins_earned: coinsEarned
        });

        // Ajouter les pièces
        await this.db.addCoins(inviter.id, guildId, coinsEarned);

        // Parrainage L2 (Bonus pour le parrain de l'inviteur)
        const l2Inviter = await this.db.getInviterOf(inviter.id, guildId);
        if (l2Inviter) {
            const l2Bonus = 5;
            await this.db.addCoins(l2Inviter, guildId, l2Bonus);
            this.logger.info(`Bonus Parrainage L2: ${l2Bonus} pièces pour ${l2Inviter}`);
        }

        // Notification DM
        try {
            const { createEmbed } = require('./utils/embeds');
            const rewardEmbed = createEmbed({
                title: '💰 Récompense d\'Invitation',
                description: `Félicitations ! Vous avez gagné **${coinsEarned}** pièces car **${member.user.username}** a rejoint le serveur.`,
                color: 0x2ecc71,
                fields: [
                    { name: '👤 Membre', value: member.user.tag, inline: true },
                    { name: '🔑 Code', value: `\`${invite ? invite.code : 'Vanity'}\``, inline: true }
                ]
            });
            await inviter.send({ embeds: [rewardEmbed] });
        } catch (e) { }

        await this.updateRewardRoles(inviter, guildId);
    }

    async updateRewardRoles(user, guildId) {
        const userData = await this.db.getCoins(user.id, guildId);
        const coins = userData.coins;
        const guild = this.client.guilds.cache.get(guildId);
        const member = await guild.members.fetch(user.id).catch(() => null);
        if (!member) return;

        const roles = await this.db.getRewardRoles(guildId);
        let roleToAdd = null;
        let durationDays = 0;

        if (coins >= 1500) { roleToAdd = roles.platinum; durationDays = 56; }
        else if (coins >= 1000) { roleToAdd = roles.gold; durationDays = 28; }
        else if (coins >= 500) { roleToAdd = roles.silver; durationDays = 14; }
        else if (coins >= 100) { roleToAdd = roles.bronze; durationDays = 7; }

        if (roleToAdd && guild.roles.cache.has(roleToAdd)) {
            if (!member.roles.cache.has(roleToAdd)) {
                for (const rId of Object.values(roles)) {
                    if (member.roles.cache.has(rId) && rId !== roleToAdd) {
                        await member.roles.remove(rId).catch(() => { });
                        await this.db.removeTempRole(user.id, guildId, rId);
                    }
                }
                await member.roles.add(roleToAdd).catch(() => { });
            }
            const expiresAt = Math.floor(Date.now() / 1000) + (durationDays * 24 * 60 * 60);
            await this.db.addTempRole(user.id, guildId, roleToAdd, expiresAt);
        }
    }

    async sendWelcomeMessage(member, inviter) {
        try {
            const { createEmbed } = require('./utils/embeds');
            const welcomeEmbed = createEmbed({
                title: `👋 Bienvenue sur ${member.guild.name} !`,
                description: `Salut ${member.user.username} !${inviter ? `\n👤 Invité par **${inviter.username}**.` : ''}`,
                color: 0x5865F2,
                fields: [
                    { name: '💰 Invitations', value: '`/invites menu` ➜ Gagne **20 pièces** par membre.' },
                    { name: '🛡️ Teams', value: '`/team create` ➜ Crée ton clan pour des bonus.' }
                ]
            });
            await member.send({ embeds: [welcomeEmbed] }).catch(() => { });
        } catch (e) { }
    }

    setupVoiceTracking() {
        this.client.on('voiceStateUpdate', async (oldState, newState) => {
            if (newState.member.user.bot) return;
            if (!oldState.channelId && newState.channelId) {
                newState.member.voiceStart = Date.now();
            } else if (oldState.channelId && !newState.channelId && newState.member.voiceStart) {
                const duration = Math.floor((Date.now() - newState.member.voiceStart) / 60000);
                if (duration >= 1) {
                    await this.handleQuestProgress(newState.member.id, newState.guild.id, 'voice', duration);
                    // Reward coins for voice: 1 coin per 10 min
                    const coins = Math.floor(duration / 10);
                    if (coins > 0) await this.db.addCoins(newState.member.id, newState.guild.id, coins);
                }
                newState.member.voiceStart = null;
            }
        });
    }

    async handleQuestProgress(userId, guildId, type, amount) {
        const progress = await this.db.incrementQuestProgress(userId, guildId, type, amount);
        if (progress && progress.is_completed && !progress.already_rewarded) {
            const reward = 100;
            await this.db.addCoins(userId, guildId, reward);
            await this.db.run('UPDATE user_quests SET already_rewarded = 1 WHERE id = ?', [progress.id]);
            try {
                const user = await this.client.users.fetch(userId);
                const { createEmbed } = require('./utils/embeds');
                const embed = createEmbed({
                    title: '🏆 Quête Terminée !',
                    description: `Félicitations ! Vous avez terminé votre quête et gagné **${reward}** pièces.`,
                    color: 0x2ecc71
                });
                await user.send({ embeds: [embed] }).catch(() => { });
            } catch (e) { }
        }
    }

    async handleCommand(interaction) {
        const command = this.commands.get(interaction.commandName);
        if (!command) return;
        try {
            await command.execute(interaction, this);
        } catch (error) {
            this.handleError(interaction, error, `commande ${interaction.commandName}`);
        }
    }

    async handleComponent(interaction) {
        const customId = interaction.customId;
        if (customId.startsWith('status-select_')) {
            const action = customId.split('_')[1];
            const statuses = { 'online': 'online', 'idle': 'idle', 'dnd': 'dnd', 'invisible': 'invisible' };
            if (statuses[action]) {
                this.client.user.setStatus(statuses[action]);
                return interaction.reply({ content: `✅ Statut mis à jour : **${action.toUpperCase()}**`, flags: 64 });
            }
        }
        const [commandName, action] = customId.split('_');
        const command = this.commands.get(commandName);
        if (command && command.handleInteraction) {
            try { await command.handleInteraction(interaction, this, action); }
            catch (error) { this.handleError(interaction, error, `composant ${customId}`); }
        }
    }

    async handleModal(interaction) {
        const [commandName, action] = interaction.customId.split('_');
        const command = this.commands.get(commandName);
        if (command && command.handleModal) {
            try { await command.handleModal(interaction, this, action); }
            catch (error) { this.handleError(interaction, error, `modal ${interaction.customId}`); }
        }
    }

    handleError(interaction, error, context) {
        this.logger.error(`Erreur ${context}:`, error);
        const responseMethod = interaction.replied || interaction.deferred ? 'followUp' : 'reply';
        interaction[responseMethod]({ content: '❌ Une erreur est survenue.', flags: 64 }).catch(() => { });
    }

    async sendStatusEmbed(userId) {
        try {
            const user = await this.client.users.fetch(userId).catch(() => null);
            if (!user) return;
            const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
            const { createEmbed } = require('./utils/embeds');
            const embed = createEmbed({ title: '✨ Panneau de Statut', color: 0x5865F2 });
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('status-select_online').setLabel('En ligne').setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId('status-select_invisible').setLabel('Invisible').setStyle(ButtonStyle.Primary)
            );
            await user.send({ embeds: [embed], components: [row] }).catch(() => { });
        } catch (e) { }
    }

    async logToGuild(guildId, message, type = 'info') {
        const settings = await this.db.getGuildSettings(guildId);
        if (!settings.log_channel_id) return;
        
        const guild = this.client.guilds.cache.get(guildId);
        const channel = guild?.channels.cache.get(settings.log_channel_id);
        if (!channel) return;

        const colors = {
            info: 0x3498db,
            success: 0x2ecc71,
            warning: 0xf1c40f,
            error: 0xe74c3c,
            security: 0x9b59b6
        };

        const icons = {
            info: 'ℹ️',
            success: '✅',
            warning: '⚠️',
            error: '❌',
            security: '🛡️'
        };

        const { createEmbed } = require('./utils/embeds');
        const embed = createEmbed({
            title: `${icons[type] || '📝'} Log Système`,
            description: message,
            color: colors[type] || colors.info,
            timestamp: true
        });

        await channel.send({ embeds: [embed] }).catch(() => { });
    }

    async logEmbedToGuild(guildId, embed) {
        const settings = await this.db.getGuildSettings(guildId);
        if (!settings.log_channel_id) return;
        const guild = this.client.guilds.cache.get(guildId);
        const channel = guild?.channels.cache.get(settings.log_channel_id);
        if (channel) await channel.send({ embeds: [embed] }).catch(() => { });
    }

    async checkExpiredRoles() {
        try {
            const expired = await this.db.getExpiredRoles();
            for (const entry of expired) {
                const guild = this.client.guilds.cache.get(entry.guild_id);
                const member = await guild?.members.fetch(entry.user_id).catch(() => null);
                if (member) await member.roles.remove(entry.role_id).catch(() => { });
                await this.db.removeTempRole(entry.user_id, entry.guild_id, entry.role_id);
            }
        } catch (e) { }
    }
}

new InviteBot();
