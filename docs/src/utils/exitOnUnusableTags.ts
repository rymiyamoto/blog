import { type TaggedPost, unusableTagProblems } from '../../../scripts/lib/unusable-tags'

export function exitOnUnusableTags(posts: TaggedPost[]): void {
  const problems = unusableTagProblems(posts)
  if (problems.length > 0) {
    problems.forEach(problem => console.error(problem))
    process.exit(1)
  }
}
