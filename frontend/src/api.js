import axios from "axios";

const api = axios.create({ baseURL: "" }); // uses Vite proxy

export const getNotes  = (params) => api.get("/notes", { params }).then(r => r.data);
export const getNote   = (id) => api.get(`/notes/${id}`).then(r => r.data);
export const createNote = (data) => api.post("/notes", data).then(r => r.data);
export const updateNote = (id, data) => api.put(`/notes/${id}`, data).then(r => r.data);
export const deleteNote = (id) => api.delete(`/notes/${id}`).then(r => r.data);
export const pinNote   = (id) => api.patch(`/notes/${id}/pin`).then(r => r.data);
export const getTags   = () => api.get("/tags").then(r => r.data);
