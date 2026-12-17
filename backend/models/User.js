const bcrypt = require('bcryptjs');
const { createMySQLModel } = require('../config/mysqlModel');

const BaseUser = createMySQLModel('users');

const isBcryptHash = (val) => typeof val === 'string' && /^\$2[aby]\$\d{2}\$/.test(val);

async function hashPasswordIfNeeded(pwd) {
  if (!pwd || typeof pwd !== 'string' || isBcryptHash(pwd)) return pwd;
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(pwd, salt);
}

function attachUserMethods(doc) {
  if (!doc) return null;

  if (typeof doc.comparePassword !== 'function') {
    Object.defineProperty(doc, 'comparePassword', {
      enumerable: false,
      configurable: true,
      value: async function (enteredPassword) {
        if (!this.password || enteredPassword === undefined || enteredPassword === null) {
          return false;
        }
        const candidate = String(enteredPassword);
        if (isBcryptHash(this.password)) {
          return bcrypt.compare(candidate, this.password);
        }
        // Reject non-bcrypt hashes (legacy plaintext) - security hardening
        return false;
      },
    });
  }

  if (typeof doc.save === 'function' && !doc._userSaveWrapped) {
    const origSave = doc.save;
    Object.defineProperty(doc, '_userSaveWrapped', { enumerable: false, value: true });
    Object.defineProperty(doc, 'save', {
      enumerable: false,
      configurable: true,
      value: async function () {
        if (this.password && !isBcryptHash(this.password)) {
          this.password = await hashPasswordIfNeeded(this.password);
        }
        const saved = await origSave.call(this);
        return attachUserMethods(saved);
      },
    });
  }

  return doc;
}

function wrapQueryBuilder(qb, isArray) {
  const origExec = qb.exec.bind(qb);
  qb.exec = async () => {
    const res = await origExec();
    if (isArray) return Array.isArray(res) ? res.map(attachUserMethods) : res;
    return attachUserMethods(res);
  };
  return qb;
}

const User = function (data = {}) {
  const doc = new BaseUser(data);
  return attachUserMethods(doc);
};

Object.assign(User, BaseUser);

User.find = (query = {}) => wrapQueryBuilder(BaseUser.find(query), true);
User.findOne = (query = {}) => wrapQueryBuilder(BaseUser.findOne(query), false);
User.findById = (id) => wrapQueryBuilder(BaseUser.findById(id), false);

User.create = async (data) => {
  if (Array.isArray(data)) {
    return User.insertMany(data);
  }
  const payload = { ...data };
  if (payload.password) {
    payload.password = await hashPasswordIfNeeded(payload.password);
  }
  const created = await BaseUser.create(payload);
  return attachUserMethods(created);
};

User.insertMany = async (docs = []) => {
  const results = [];
  for (const d of docs) {
    results.push(await User.create(d));
  }
  return results;
};

User.findOneAndUpdate = async (query, update = {}, opts = {}) => {
  const nextUpdate = { ...update };
  if (nextUpdate.$set && nextUpdate.$set.password) {
    nextUpdate.$set = {
      ...nextUpdate.$set,
      password: await hashPasswordIfNeeded(nextUpdate.$set.password),
    };
  } else if (nextUpdate.password) {
    nextUpdate.password = await hashPasswordIfNeeded(nextUpdate.password);
  }
  const updated = await BaseUser.findOneAndUpdate(query, nextUpdate, opts);
  return attachUserMethods(updated);
};

User.findByIdAndUpdate = async (id, update = {}, opts = {}) => {
  return User.findOneAndUpdate({ _id: String(id) }, update, opts);
};

module.exports = User;
