const log4js = require('log4js');
const logger = log4js.getLogger('onAcknowledgeReportButtonClick');
const { logLevel, opsGuild } = require('../../../../config.json');
logger.level = logLevel;
const { MessageFlags } = require('discord.js');

const { acknowledgeReport } = require('../../../../util/message/ReportMessageFunctions');

async function handleAcknowledgeReportButtonClick(interaction) {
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
	await acknowledgeReport(dbId);
	await interaction.editReply({ content: `Report #${dbId} has been acknowledged.` });
}

module.exports = {
	handleAcknowledgeReportButtonClick,
};
