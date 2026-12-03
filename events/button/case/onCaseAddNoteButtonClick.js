const log4js = require('log4js');
const logger = log4js.getLogger('onCaseAddNoteButtonClick');
const { MessageFlags } = require('discord.js');
const { logLevel, opsGuild } = require('../../../config.json');
logger.level = logLevel;

const { buildCaseAddNoteModal } = require('../../../util/builders/ModalFunctions');

async function handleCaseAddNoteButtonClick(interaction) {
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
	logger.debug(`Handling case add note button click for DB ID: ${dbId}`);
	const modal = buildCaseAddNoteModal(dbId);
	await interaction.showModal(modal);
}

module.exports = {
	handleCaseAddNoteButtonClick,
};
