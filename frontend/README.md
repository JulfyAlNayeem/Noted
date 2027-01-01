# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Noted app

The Expo app includes `/login`, `/register`, the encrypted notes dashboard at
`/`, archived notes at `/archived`, and public shared notes at `/shared/:shareId`.
It targets Android and web; there is no separate marketing or introduction
homepage.

Registration creates the per-user encryption salt used by the legacy client.
Auth sessions and encryption keys are stored in browser local storage on web
and secure storage on Android.

Note text is encrypted locally and saved in Expo SQLite as the user types.
Create, update, pin, archive, and delete operations are queued there when the
server is unavailable and are retried every 15 seconds or whenever the app
returns to the foreground. Export copies the encrypted note records to the
clipboard; Import reads a compatible encrypted export from the clipboard.
Exports should be kept private because they are only useful with the matching
account encryption key and account.

The API defaults to `http://localhost:3001/api` on web and
`http://10.0.2.2:3001/api` in the Android emulator. Set `EXPO_PUBLIC_API_URL`
when the API is hosted elsewhere. Set `EXPO_PUBLIC_SOCKET_URL` if the realtime
Socket.IO server is on a different host, and `EXPO_PUBLIC_WEB_URL` if shared
links should point to a deployed web app:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.10:3001/api
EXPO_PUBLIC_SOCKET_URL=http://192.168.1.10:3001
EXPO_PUBLIC_WEB_URL=https://notes.example.com
```

For a physical Android device, use the computer's LAN IP and ensure the backend
is reachable from the device. Configure `CORS_ORIGINS` on the backend with
comma-separated web origins if they differ from the default localhost ports
5173, 3000, and 8081. The setting is used by both HTTP and Socket.IO.
