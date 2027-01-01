import DefaultTheme from 'vitepress/theme'
import PostCardList from '@/components/Post/PostCardList.vue'
import PostCard from '@/components/Post/PostCard.vue'
import LinkCard from '@/components/Post/LinkCard.vue'
import XPost from '@/components/Post/XPost.vue'

export default {
  ...DefaultTheme,
  enhanceApp({ app }) {
    app.component('PostCardList', PostCardList)
    app.component('PostCard', PostCard)
    app.component('LinkCard', LinkCard)
    app.component('XPost', XPost)
  }
}
