'use strict';
const vscode = require('vscode');

const ACTIONS = [
  ['Start here: Project Overview', 'cassets.projectUnderstanding', 'project', 'Understand your repository and available actions'],
  ['Check developer prerequisites', 'cassets.checkPrerequisites', 'checklist', 'Review required local tools'],
  ['Contributor onboarding', 'cassets.showOnboarding', 'book', 'Review setup and development guidance'],
  ['Architecture Explorer', 'cassets.architectureExplorer', 'type-hierarchy', 'Inspect source dependencies and evidence'],
  ['Workspace Doctor', 'cassets.runWorkspaceDoctor', 'pulse', 'Inspect workspace readiness'],
  ['Workspace Package Graph', 'cassets.showWorkspaceGraph', 'references', 'Explore package relationships'],
  ['How to Run', 'cassets.howToRun', 'play', 'Find supported development commands'],
  ['Run workspace script', 'cassets.runWorkspaceScript', 'terminal', 'Review and run an existing script'],
  ['Task history', 'cassets.showTaskHistory', 'history', 'Inspect task results'],
  ['Refresh readiness', 'cassets.rescanWorkspace', 'refresh', 'Refresh repository inspection']
];

class CodeSightSidebarProvider {
  getTreeItem(item) { return item; }
  getChildren() {
    return ACTIONS.map(([label, command, icon, description]) => {
      const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
      item.iconPath = new vscode.ThemeIcon(icon);
      item.tooltip = description;
      item.description = '';
      item.command = { command, title: label };
      return item;
    });
  }
}
module.exports = { CodeSightSidebarProvider };
