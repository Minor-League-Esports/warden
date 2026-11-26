const log4js = require('log4js');
const logger = log4js.getLogger('onReportReplyButtonClick');
const { logLevel, opsGuild } = require('../../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { buildReportReplyModal } = require('../../../../util/builders/ModalFunctions');

async function handleReportReplyButtonClick(interaction) {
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
	const modal = buildReportReplyModal(dbId);
	await interaction.showModal(modal);
}

module.exports = {
	handleReportReplyButtonClick,
};
