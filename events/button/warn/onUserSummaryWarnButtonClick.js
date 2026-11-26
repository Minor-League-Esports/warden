const log4js = require('log4js');
const logger = log4js.getLogger('onUserSummaryWarnButtonClick');
const { logLevel, opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { buildWarnUserModal } = require('../../../util/builders/ModalFunctions');

async function handleUserSummaryWarnButtonClick(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	const buttonId = interaction.customId;
	const [, subjectId, caseId] = buttonId.split(':');
	const modal = buildWarnUserModal(subjectId, caseId);
	await interaction.showModal(modal);
}

module.exports = {
	handleUserSummaryWarnButtonClick,
};
