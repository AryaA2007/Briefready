export const isDeliverable = (item) =>
  item.label === 'Confirmed' &&
  !item.excluded &&
  (item.category === 'deliverable' || item.category === 'feature')

export const withStatus = (project, status) => project.decisions.filter((d) => d.status === status)

export const projectName = (project) => {
  if (project.name) return project.name
  const main = project.items.find(isDeliverable) || project.items[0]
  return main ? main.title : 'Untitled project'
}

export const sourceLabel = (kind) =>
  ({ reply: 'Client reply', user: 'Edited by you' })[kind] || 'Original request'
