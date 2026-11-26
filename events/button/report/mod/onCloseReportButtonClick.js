const log4js = require('log4js');
const logger = log4js.getLogger('onCloseReportButtonClick');
const { logLevel, opsGuild } = require('../../../../config.json');
logger.level = logLevel;
const { MessageFlags } = require('discord.js');

const { generateCloseReportConfirmationButtons } = require('../../../../util/builders/ButtonFunctions');

async function handleCloseReportButtonClick(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	const buttonId = interaction.customId;
	const [, dbId] = buttonId.split(':');
	await interaction.deferReply();
	const report = await globalThis.databaseManager.getReportById(dbId);
	if (String(report.getStatus()).toUpperCase() === 'CLOSED') {
		await interaction.editReply({ content: `Report #${dbId} is already closed.` });
		return;
	}

	await interaction.editReply({
		content: `Are you sure you want to close Report #${dbId}?`,
		components: generateCloseReportConfirmationButtons(dbId, interaction.user.id),
	});
}

module.exports = {
	handleCloseReportButtonClick,
};
