const log4js = require('log4js');
const logger = log4js.getLogger('onCaseCreateWarningButtonClick');
const { logLevel, opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { buildWarnUserModal } = require('../../../util/builders/ModalFunctions');

async function handleCaseCreateWarningButtonClick(interaction) {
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
	const kase = await globalThis.databaseManager.getCaseById(dbId);
	const modal = buildWarnUserModal(kase.getSubjectId(), dbId);
	await interaction.showModal(modal);
}

module.exports = {
	handleCaseCreateWarningButtonClick,
};
