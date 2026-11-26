const log4js = require('log4js');
const logger = log4js.getLogger('onConfirmCloseReportButtonClick');
const { logLevel, opsGuild } = require('../../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { closeReport } = require('../../../../util/message/ReportMessageFunctions');

async function handleConfirmCloseReportButtonClick(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	const buttonId = interaction.customId;
	const [, dbId, userId] = buttonId.split(':');
	if (interaction.user.id !== userId) {
		await interaction.reply({
			content: 'Only the moderator who started this confirmation can use it.',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	await interaction.deferReply();
	const report = await globalThis.databaseManager.getReportById(dbId);
	if (String(report.getStatus()).toUpperCase() === 'CLOSED') {
		await interaction.editReply({ content: `Report #${dbId} is already closed.` });
		return;
	}
	await closeReport(dbId);
	await interaction.editReply({ content: `Report #${dbId} has been closed.` });
	await interaction.message.edit({
		content: `Report #${dbId} has been closed.`,
		components: [],
	});
}

module.exports = {
	handleConfirmCloseReportButtonClick,
};
