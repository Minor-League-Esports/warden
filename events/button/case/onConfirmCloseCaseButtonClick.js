const log4js = require('log4js');
const logger = log4js.getLogger('onConfirmCloseCaseButtonClick');
const { logLevel, opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;
const { closeCase, closeCaseThread } = require('../../../util/message/CaseMessageFunctions');

async function handleConfirmCloseCaseButtonClick(interaction) {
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
	const caseObj = await globalThis.databaseManager.getCaseById(dbId);
	if (String(caseObj.getStatus()).toUpperCase() === 'CLOSED') {
		await interaction.editReply({ content: `Case #${dbId} is already closed.` });
		return;
	}
	await closeCase(caseObj);
	await interaction.editReply({ content: `Case #${dbId} has been closed.` });
	// Remove buttons from the prompt message
	await interaction.message.edit({
		components: [],
	});
	// Finally, close the thread
	await closeCaseThread(caseObj);
}

module.exports = {
	handleConfirmCloseCaseButtonClick,
};
