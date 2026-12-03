const log4js = require('log4js');
const logger = log4js.getLogger('onReportAddNoteButtonClick');
const { logLevel, opsGuild } = require('../../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { buildReportAddNoteModal } = require('../../../../util/builders/ModalFunctions');

async function handleReportAddNoteButtonClick(interaction) {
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
	const modal = buildReportAddNoteModal(dbId);
	await interaction.showModal(modal);
}

module.exports = {
	handleReportAddNoteButtonClick,
};
