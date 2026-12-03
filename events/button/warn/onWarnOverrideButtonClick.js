const log4js = require('log4js');
const logger = log4js.getLogger('onWarnOverrideButtonClick');
const { logLevel, opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { buildOverrideWarnModal } = require('../../../util/builders/ModalFunctions');

async function handleWarnOverrideButtonClick(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	const buttonId = interaction.customId;
	const [, dbId, moderatorId, caseId] = buttonId.split(':');
	logger.debug(
		`Handling warn override button click for DB ID: ${dbId}, Moderator ID: ${moderatorId}, Case ID: ${caseId}`,
	);
	const modal = buildOverrideWarnModal(dbId, moderatorId, caseId);
	await interaction.showModal(modal);
}

module.exports = {
	handleWarnOverrideButtonClick,
};
