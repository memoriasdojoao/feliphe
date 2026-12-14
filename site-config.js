// Configuração pública do BUBA, carregada em todos os dispositivos.
window.SCOUTING_CONFIG = {
  photoUrl: "./feliphe-profile.jpg",
  accountCreated: "2026-12-13",
  // Barra de resultados de futebol. Cole aqui o endereço do Worker (veja o LEIA-ME). Vazio = barra desativada.
  ticker: { endpoint: "", refreshSeconds: 60 },
  // Servidor de dados (Firebase). O e-mail precisa ser igual ao usuário cadastrado em Authentication > Users.
  firebase: {
    apiKey: "AIzaSyD-YcMcR-d9tc5aZGHTLVRMswVgo3-E0mQ",
    databaseURL: "https://buba-363e1-default-rtdb.firebaseio.com",
    email: "feliphepasetto@gmail.com"
  }
};
