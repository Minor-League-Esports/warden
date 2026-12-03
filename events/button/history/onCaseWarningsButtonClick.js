const { showCasePage } = require('./caseHistoryPager');
const { opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');

async function handleCaseWarningsButtonClick(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	const [, caseId] = interaction.customId.split(':');
	await interaction.deferReply();
	await showCasePage(interaction, 'warnings', caseId, 0, false);
}

module.exports = {
	handleCaseWarningsButtonClick,
};
