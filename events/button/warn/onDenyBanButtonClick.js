const log4js = require('log4js');
const logger = log4js.getLogger('onDenyBanButtonClick');
const { logLevel, opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { PermissionFlagsBits } = require('discord.js');

async function handleDenyBanButtonClick(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	// Check permissions
	if (!interaction.member.permissions.has(PermissionFlagsBits.BanMembers)) {
		logger.warn(`User ${interaction.user.id} attempted to deny a ban without sufficient permissions.`);
		await interaction.reply({ content: 'You do not have permission to deny bans.' });
		return;
	}

	// Remove buttons after click
	await interaction.update({
		components: [],
	});
	await interaction.followUp({ content: `Ban has been denied by <@${interaction.user.id}>.` });
}

module.exports = {
	handleDenyBanButtonClick,
};
