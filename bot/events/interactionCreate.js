module.exports = {
    name: 'interactionCreate',
    async execute(interaction, bot) {
        const restrictedChannelId = '1310942203937292318';

        if (interaction.isChatInputCommand() || interaction.isButton() || interaction.isStringSelectMenu() || interaction.isModalSubmit()) {
            const channel = interaction.channel;
            const isTeamChannel = channel && channel.name && channel.name.startsWith('team-');

            if (interaction.guildId && interaction.channelId !== restrictedChannelId && !isTeamChannel) {
                return interaction.reply({
                    content: `🛑 Cette interface ne peut être utilisée que dans le salon <#${restrictedChannelId}>.`,
                    flags: 64
                });
            }
        }

        if (interaction.isChatInputCommand()) {
            await bot.handleCommand(interaction);
        } else if (interaction.isButton() || interaction.isStringSelectMenu()) {
            await bot.handleComponent(interaction);
        } else if (interaction.isModalSubmit()) {
            await bot.handleModal(interaction);
        }
    }
};
