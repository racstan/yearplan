import obsidian from 'eslint-plugin-obsidianmd';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	{ ignores: ['main.js', 'node_modules/**', 'tests/**', '*.mjs', 'vitest.config.ts'] },
	...obsidian.configs.recommended,
	{
		languageOptions: {
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
		rules: {
			'obsidianmd/ui/sentence-case': [
				'warn',
				{
					brands: ['Obsidian', 'Markdown', 'Yearplan', 'Claudian', 'Oh My Claudian', 'Copilot', 'AI Scheduler', 'Tasks', 'Dataview', 'Templater', 'ntfy'],
					acronyms: ['AI', 'UI', 'ID', 'OK'],
				},
			],
		},
	},
);
